import Foundation
import OpenAPIURLSession
import OSLog

struct MealieAPI {
    private static let logger = Logger(
        subsystem: Bundle.main.bundleIdentifier ?? "MealieShoppingAssistant",
        category: "MealieAPI"
    )

    private let client: Client

    init(baseURL: URL, apiKey: String) {
        client = Client(
            serverURL: baseURL,
            transport: URLSessionTransport(),
            middlewares: [MealieAuthenticationMiddleware(apiKey: apiKey)]
        )
    }

    func shoppingLists() async throws -> [ShoppingListSummary] {
        do {
            let response = try await client.getAllApiHouseholdsShoppingListsGet(
                query: .init(page: 1, perPage: -1)
            )
            return try response.ok.body.json.items
        } catch {
            Self.log(error, operation: "fetch shopping lists")
            throw error
        }
    }

    func shoppingList(id: String) async throws -> [ShoppingItem] {
        do {
            let response = try await client.getOneApiHouseholdsShoppingListsItemIdGet(
                path: .init(itemId: id)
            )
            return try response.ok.body.json.listItems ?? []
        } catch {
            Self.log(error, operation: "fetch shopping list")
            throw error
        }
    }

    func markChecked(_ item: ShoppingItem) async throws {
        do {
            let update = try Components.Schemas.ShoppingListItemOutOutput.checkedUpdate(for: item)
            let response = try await client.updateOneApiHouseholdsShoppingItemsItemIdPut(
                path: .init(itemId: item.id),
                body: .json(update)
            )
            _ = try response.ok
        } catch {
            Self.log(error, operation: "mark shopping item checked")
            throw error
        }
    }

    func deleteItem(id: String) async throws {
        do {
            let response = try await client.deleteOneApiHouseholdsShoppingItemsItemIdDelete(
                path: .init(itemId: id)
            )
            _ = try response.ok
        } catch {
            Self.log(error, operation: "delete shopping item")
            throw error
        }
    }

    private static func log(_ error: Error, operation: String) {
        logger.error(
            "Mealie API failed to \(operation, privacy: .public): \(error.localizedDescription, privacy: .public)"
        )
    }
}
