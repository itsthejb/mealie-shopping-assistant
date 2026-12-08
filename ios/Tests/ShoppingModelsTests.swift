import XCTest
@testable import MealieShoppingAssistant

final class ShoppingModelsTests: XCTestCase {
    func testSearchUsesOnlyAnEncodedIngredientName() throws {
        let url = try ShoppingSearchURL.make(
            template: "https://shop.example/search?q=%s",
            query: "green apples & pears"
        )

        XCTAssertEqual(
            URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first?.value,
            "green apples & pears"
        )
    }

    func testSearchRequiresExactlyOneSupportedPlaceholder() {
        XCTAssertThrowsError(
            try ShoppingSearchURL.make(
                template: "https://shop.example/search?q=%s&term={query}",
                query: "apples"
            )
        )
        XCTAssertThrowsError(
            try ShoppingSearchURL.make(
                template: "https://shop.example/search?q=%s&again=%s",
                query: "apples"
            )
        )
    }

    func testIngredientSearchKeepsProductNamesAndRemovesKnownQuantitiesAndUnits() {
        XCTAssertEqual(item(id: "apples", checked: false, display: "2 apples").ingredientName, "apples")
        XCTAssertEqual(item(id: "flour", checked: false, display: "1 kg flour").ingredientName, "flour")
    }

    func testOnlyItemsCheckedDuringThisSessionAreEligibleForDeletion() {
        let items = [
            item(id: "previously-checked", checked: true),
            item(id: "checked-now", checked: true),
            item(id: "still-open", checked: false)
        ]

        XCTAssertEqual(
            ShoppingSearchURL.itemsCheckedThisSession(
                from: items,
                checkedIDs: ["checked-now", "still-open"]
            ).map(\.id),
            ["checked-now"]
        )
    }

    func testCheckedItemUpdatePreservesMealieFoodDescription() throws {
        let data = Data(#"{"id":"item","shoppingListId":"list","checked":false,"groupId":"group","householdId":"household","food":{"id":"food","name":"Apples","description":"Keep this field","substitutions":[]},"unit":{"id":"unit","name":"kg"},"quantity":2}"#.utf8)
        let item = try JSONDecoder().decode(ShoppingItem.self, from: data)
        let update = try JSONEncoder().encode(ShoppingItem.checkedUpdate(for: item))
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: update) as? [String: Any])
        let food = try XCTUnwrap(object["food"] as? [String: Any])

        XCTAssertEqual(object["checked"] as? Bool, true)
        XCTAssertEqual(food["description"] as? String, "Keep this field")
    }

    func testLegacySupermarketSettingsMigrateToCollection() throws {
        let suiteName = UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suiteName))
        defer { defaults.removePersistentDomain(forName: suiteName) }
        defaults.set("Old Shop", forKey: "supermarketName")
        defaults.set("https://shop.example/search?q=%s", forKey: "searchURLTemplate")

        let supermarkets = try SupermarketPreferences.load(from: defaults)

        XCTAssertEqual(supermarkets, [
            Supermarket(
                id: "legacy-supermarket",
                name: "Old Shop",
                searchURLTemplate: "https://shop.example/search?q=%s"
            )
        ])
        XCTAssertNotNil(defaults.data(forKey: "supermarkets"))
    }

    func testSupermarketSelectionPersistsAndFallsBackToFirstConfigured() throws {
        let suiteName = UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suiteName))
        defer { defaults.removePersistentDomain(forName: suiteName) }
        let supermarkets = [
            Supermarket(id: "market-a", name: "A", searchURLTemplate: "https://a.example/?q=%s"),
            Supermarket(id: "market-b", name: "B", searchURLTemplate: "https://b.example/?q=%s")
        ]
        SupermarketPreferences.saveSelection("market-b", to: defaults)

        XCTAssertEqual(
            SupermarketPreferences.restoreSelection(from: defaults, supermarkets: supermarkets),
            "market-b"
        )

        SupermarketPreferences.saveSelection("removed-market", to: defaults)
        XCTAssertEqual(
            SupermarketPreferences.restoreSelection(from: defaults, supermarkets: supermarkets),
            "market-a"
        )
        XCTAssertEqual(defaults.string(forKey: "lastSelectedSupermarketID"), "market-a")
        XCTAssertEqual(SupermarketPreferences.restoreSelection(from: defaults, supermarkets: []), "")
    }

    func testShoppingListPreservesMealieTimestampFormats() throws {
        let timestamp = "2025-12-03T11:56:35.265377"
        let data = Data(#"{"id":"list","householdId":"household","groupId":"group","userId":"user","createdAt":"\#(timestamp)"}"#.utf8)
        let list = try JSONDecoder().decode(ShoppingListSummary.self, from: data)

        XCTAssertEqual(list.createdAt, timestamp)
    }

    private func item(id: String, checked: Bool, display: String = "1 kg Apples") -> ShoppingItem {
        ShoppingItem(
            display: display,
            shoppingListId: "list",
            checked: checked,
            id: id,
            groupId: "group",
            householdId: "household"
        )
    }
}
