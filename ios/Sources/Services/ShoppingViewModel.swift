import Foundation
import SwiftUI

@MainActor
final class ShoppingViewModel: ObservableObject {
    @Published var mealieURL: String
    @Published var apiKey: String
    @Published var supermarketName: String
    @Published var searchURLTemplate: String
    @Published private(set) var lists: [ShoppingListSummary] = []
    @Published private(set) var selectedListID = ""
    @Published private(set) var items: [ShoppingItem] = []
    @Published private(set) var currentIndex = 0
    @Published private(set) var searchURL: URL?
    @Published private(set) var statusMessage = "Configure Mealie and your supermarket to begin."
    @Published private(set) var errorMessage: String?
    @Published private(set) var isBusy = false
    @Published var showCompletionDialog = false
    @Published private(set) var celebrationCount = 0

    private let defaults: UserDefaults
    private let keychain: KeychainStore
    private var activeListID = ""
    private var sessionCheckedItemIDs = Set<String>()
    private var deletionCandidates: [ShoppingItem] = []

    init(defaults: UserDefaults = .standard, keychain: KeychainStore = KeychainStore()) {
        self.defaults = defaults
        self.keychain = keychain
        mealieURL = defaults.string(forKey: "mealieURL") ?? ""
        supermarketName = defaults.string(forKey: "supermarketName") ?? ""
        searchURLTemplate = defaults.string(forKey: "searchURLTemplate") ?? ""
        selectedListID = defaults.string(forKey: "lastShoppingListID") ?? ""
        do {
            apiKey = try keychain.read() ?? ""
        } catch {
            apiKey = ""
            errorMessage = error.localizedDescription
        }
    }

    var isConfigured: Bool {
        !mealieURL.isEmpty && !apiKey.isEmpty && !supermarketName.isEmpty && !searchURLTemplate.isEmpty
    }

    var isShopping: Bool {
        !activeListID.isEmpty
    }

    var itemCount: Int {
        items.count
    }

    var sessionCheckedItemCount: Int {
        deletionCandidates.count
    }

    var currentItem: ShoppingItem? {
        items.indices.contains(currentIndex) ? items[currentIndex] : nil
    }

    var itemNumber: Int {
        currentIndex + 1
    }

    func selectList(_ listID: String) {
        selectedListID = listID
        if listID.isEmpty {
            defaults.removeObject(forKey: "lastShoppingListID")
        } else {
            defaults.set(listID, forKey: "lastShoppingListID")
        }
        endShopping()
    }

    func dismissError() {
        errorMessage = nil
    }

    func saveSettings() async -> Bool {
        do {
            let baseURL = try validatedBaseURL(mealieURL)
            guard !apiKey.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  !supermarketName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                throw ConfigurationError.missingFields
            }
            _ = try ShoppingSearchURL.make(template: searchURLTemplate, query: "test")
            try keychain.save(apiKey.trimmingCharacters(in: .whitespacesAndNewlines))
            mealieURL = baseURL.absoluteString.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
            supermarketName = supermarketName.trimmingCharacters(in: .whitespacesAndNewlines)
            searchURLTemplate = searchURLTemplate.trimmingCharacters(in: .whitespacesAndNewlines)
            defaults.set(mealieURL, forKey: "mealieURL")
            defaults.set(supermarketName, forKey: "supermarketName")
            defaults.set(searchURLTemplate, forKey: "searchURLTemplate")
            errorMessage = nil
            statusMessage = "Settings saved securely."
            await loadLists()
            return errorMessage == nil
        } catch {
            errorMessage = error.localizedDescription
            return false
        }
    }

    func loadLists() async {
        guard let api = makeAPI() else {
            statusMessage = "Save your Mealie and supermarket settings first."
            return
        }
        isBusy = true
        defer { isBusy = false }
        do {
            lists = try await api.shoppingLists()
            if !lists.contains(where: { $0.id == selectedListID }) {
                if lists.count == 1, let onlyList = lists.first {
                    selectedListID = onlyList.id
                    defaults.set(onlyList.id, forKey: "lastShoppingListID")
                } else {
                    selectedListID = ""
                    defaults.removeObject(forKey: "lastShoppingListID")
                }
            }
            errorMessage = nil
            statusMessage = lists.isEmpty ? "No shopping lists found." : "\(lists.count) shopping list(s) available."
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func startShopping() async {
        guard !selectedListID.isEmpty, let api = makeAPI() else {
            statusMessage = "Choose a shopping list first."
            return
        }
        isBusy = true
        defer { isBusy = false }
        do {
            let listItems = try await api.shoppingList(id: selectedListID)
            items = listItems.filter { !$0.isChecked }
            currentIndex = 0
            sessionCheckedItemIDs.removeAll()
            errorMessage = nil
            guard let item = currentItem else {
                activeListID = ""
                searchURL = nil
                statusMessage = "No unchecked items remain on this list."
                return
            }
            activeListID = selectedListID
            statusMessage = "Searching \(supermarketName). Choose and add products yourself."
            try search(item.ingredientName)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func markCurrentItem(reduceMotion: Bool) async {
        guard let item = currentItem, let api = makeAPI() else { return }
        isBusy = true
        defer { isBusy = false }
        do {
            try await api.markChecked(item)
            sessionCheckedItemIDs.insert(item.id)
            statusMessage = "Item marked as checked in Mealie."
            await advance(reduceMotion: reduceMotion)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func skipCurrentItem(reduceMotion: Bool) async {
        guard currentItem != nil else { return }
        isBusy = true
        defer { isBusy = false }
        await advance(reduceMotion: reduceMotion)
    }

    func searchSubstitution(_ substitution: FoodSubstitution) {
        guard let name = substitution.substituteFood?.name else { return }
        do {
            try search(name)
            statusMessage = "Searching for \(name). Choose and add products yourself."
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func keepCheckedItems() {
        deletionCandidates.removeAll()
        showCompletionDialog = false
        statusMessage = "Shopping session complete. Checked items were kept."
    }

    func deleteCheckedItems() async {
        guard let api = makeAPI() else { return }
        isBusy = true
        defer {
            isBusy = false
            deletionCandidates.removeAll()
            showCompletionDialog = false
        }
        do {
            for item in deletionCandidates {
                try await api.deleteItem(id: item.id)
            }
            let count = deletionCandidates.count
            statusMessage = count == 0
                ? "No items were checked during this session."
                : "Deleted \(count) checked item(s) from Mealie."
        } catch {
            errorMessage = "Couldn't delete all checked items. Some items may already have been deleted. \(error.localizedDescription)"
        }
    }

    func endShopping() {
        items.removeAll()
        currentIndex = 0
        activeListID = ""
        sessionCheckedItemIDs.removeAll()
        searchURL = nil
        statusMessage = "Shopping session ended. Skipped items remain unchecked."
    }

    private func advance(reduceMotion: Bool) async {
        currentIndex += 1
        if currentIndex < items.count, let item = currentItem {
            do {
                try search(item.ingredientName)
                statusMessage = "Searching \(supermarketName). Choose and add products yourself."
            } catch {
                errorMessage = error.localizedDescription
            }
            return
        }

        items.removeAll()
        currentIndex = 0
        searchURL = nil
        let completedListID = activeListID
        activeListID = ""
        guard !completedListID.isEmpty, let api = makeAPI() else { return }
        do {
            let fullList = try await api.shoppingList(id: completedListID)
            let allChecked = !fullList.isEmpty && fullList.allSatisfy(\.isChecked)
            if allChecked && !reduceMotion {
                celebrationCount += 1
                statusMessage = "Shopping list complete. Nice work!"
            } else {
                statusMessage = "Shopping session complete."
            }
            deletionCandidates = ShoppingSearchURL.itemsCheckedThisSession(
                from: fullList,
                checkedIDs: sessionCheckedItemIDs
            )
            showCompletionDialog = true
        } catch {
            errorMessage = error.localizedDescription
        }
        sessionCheckedItemIDs.removeAll()
    }

    private func search(_ query: String) throws {
        searchURL = try ShoppingSearchURL.make(template: searchURLTemplate, query: query)
    }

    private func makeAPI() -> MealieAPI? {
        guard let url = try? validatedBaseURL(mealieURL), !apiKey.isEmpty else { return nil }
        return MealieAPI(baseURL: url, apiKey: apiKey)
    }

    private func validatedBaseURL(_ value: String) throws -> URL {
        guard let url = URL(string: value.trimmingCharacters(in: .whitespacesAndNewlines)),
              let scheme = url.scheme?.lowercased(),
              ["http", "https"].contains(scheme),
              url.host != nil,
              url.user == nil,
              url.password == nil,
              url.query == nil,
              url.fragment == nil else {
            throw ConfigurationError.invalidMealieURL
        }
        return url
    }
}
