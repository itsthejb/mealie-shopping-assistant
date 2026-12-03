import Foundation
import HTTPTypes
import OpenAPIRuntime

struct MealieAuthenticationMiddleware: ClientMiddleware {
    private let apiKey: String

    init(apiKey: String) {
        self.apiKey = apiKey
    }

    func intercept(
        _ request: HTTPRequest,
        body: HTTPBody?,
        baseURL: URL,
        operationID: String,
        next: (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
    ) async throws -> (HTTPResponse, HTTPBody?) {
        var authenticatedRequest = request
        authenticatedRequest.headerFields[.authorization] = "Bearer \(apiKey)"
        return try await next(authenticatedRequest, body, baseURL)
    }
}
