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

    func testCheckedItemUpdatePreservesUnmodeledMealieFoodFields() throws {
        let data = Data(#"{"id":"item","shoppingListId":"list","checked":false,"food":{"id":"food","name":"Apples","description":"Keep this field","substitutions":[]},"unit":{"id":"unit","name":"kg"},"quantity":2}"#.utf8)
        let item = try JSONDecoder().decode(ShoppingItem.self, from: data)
        let update = try JSONEncoder().encode(ShoppingItemUpdate(item: item))
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: update) as? [String: Any])
        let food = try XCTUnwrap(object["food"] as? [String: Any])

        XCTAssertEqual(object["checked"] as? Bool, true)
        XCTAssertEqual(food["description"] as? String, "Keep this field")
    }

    private func item(id: String, checked: Bool, display: String = "1 kg Apples") -> ShoppingItem {
        ShoppingItem(
            id: id,
            shoppingListId: "list",
            checked: checked,
            position: 0,
            quantity: nil,
            foodId: nil,
            labelId: nil,
            unitId: nil,
            extras: nil,
            food: nil,
            unit: nil,
            label: nil,
            referencedRecipe: nil,
            note: nil,
            display: display,
            recipeReferences: nil
        )
    }
}
