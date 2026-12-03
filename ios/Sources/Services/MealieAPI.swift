import Foundation

struct MealieAPI {
    let baseURL: URL
    let apiKey: String
    var session: URLSession = .shared

    func shoppingLists() async throws -> [ShoppingListSummary] {
        let data = try await performRequest(
            path: "/api/households/shopping/lists?page=1&perPage=-1"
        )
        let response = try decode(ListResponse.self, from: data)
        return response.items
    }

    func shoppingList(id: String) async throws -> [ShoppingItem] {
        let data = try await performRequest(
            path: "/api/households/shopping/lists/\(Self.pathComponent(id))"
        )
        let response = try decode(ShoppingListResponse.self, from: data)
        return response.listItems
    }

    func markChecked(_ item: ShoppingItem) async throws {
        let body = try JSONEncoder().encode(ShoppingItemUpdate(item: item))
        _ = try await performRequest(
            path: "/api/households/shopping/items/\(Self.pathComponent(item.id))",
            method: "PUT",
            body: body
        )
    }

    func deleteItem(id: String) async throws {
        _ = try await performRequest(
            path: "/api/households/shopping/items/\(Self.pathComponent(id))",
            method: "DELETE"
        )
    }

    private func performRequest(
        path: String,
        method: String = "GET",
        body: Data? = nil
    ) async throws -> Data {
        let base = baseURL.absoluteString.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard let url = URL(string: "\(base)\(path)") else {
            throw APIError.invalidURL
        }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
        if let body {
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let (data, response) = try await session.data(for: request)
        guard let response = response as? HTTPURLResponse else {
            throw APIError.invalidResponse
        }
        guard (200..<300).contains(response.statusCode) else {
            let detail = (try? JSONDecoder().decode(ErrorResponse.self, from: data).detail)
            throw APIError.http(response.statusCode, detail)
        }
        return data
    }

    private func decode<Response: Decodable>(_ type: Response.Type, from data: Data) throws -> Response {
        do {
            return try JSONDecoder().decode(type, from: data)
        } catch {
            throw APIError.unexpectedResponse
        }
    }

    private static func pathComponent(_ value: String) -> String {
        value.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed.subtracting(CharacterSet(charactersIn: "/?#"))) ?? value
    }
}

private struct ListResponse: Decodable {
    let items: [ShoppingListSummary]
}

private struct ShoppingListResponse: Decodable {
    let listItems: [ShoppingItem]
}

private struct ErrorResponse: Decodable {
    let detail: String?
}

enum APIError: LocalizedError {
    case invalidURL
    case invalidResponse
    case unexpectedResponse
    case http(Int, String?)

    var errorDescription: String? {
        switch self {
        case .invalidURL:
            "The Mealie URL could not be used."
        case .invalidResponse:
            "Mealie returned an invalid response."
        case .unexpectedResponse:
            "Mealie returned data in an unexpected format."
        case .http(let status, let detail):
            "Mealie request failed (\(status))\(detail.map { ": \($0)" } ?? "")."
        }
    }
}
