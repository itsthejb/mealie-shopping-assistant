import Foundation
import OpenAPIURLSession

struct MealieAPI {
    private let client: Client

    init(baseURL: URL, apiKey: String) {
        client = Client(
            serverURL: baseURL,
            transport: URLSessionTransport(),
            middlewares: [MealieAuthenticationMiddleware(apiKey: apiKey)]
        )
    }

    func shoppingLists() async throws -> [ShoppingListSummary] {
        let response = try await client.getAllApiHouseholdsShoppingListsGet(
            query: .init(page: 1, perPage: -1)
        )
        return try response.ok.body.json.items
    }

    func shoppingList(id: String) async throws -> [ShoppingItem] {
        let response = try await client.getOneApiHouseholdsShoppingListsItemIdGet(
            path: .init(itemId: id)
        )
        return try response.ok.body.json.listItems ?? []
    }

    func markChecked(_ item: ShoppingItem) async throws {
        let update = try Components.Schemas.ShoppingListItemOutOutput.checkedUpdate(for: item)
        let response = try await client.updateOneApiHouseholdsShoppingItemsItemIdPut(
            path: .init(itemId: item.id),
            body: .json(update)
        )
        _ = try response.ok
    }

    func deleteItem(id: String) async throws {
        let response = try await client.deleteOneApiHouseholdsShoppingItemsItemIdDelete(
            path: .init(itemId: id)
        )
        _ = try response.ok
    }
}
