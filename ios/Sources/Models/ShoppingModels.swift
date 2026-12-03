import Foundation

typealias ShoppingListSummary = Components.Schemas.ShoppingListSummary
typealias ShoppingItem = Components.Schemas.ShoppingListItemOutOutput
typealias FoodSubstitution = Components.Schemas.IngredientFoodSubstitution

extension Components.Schemas.ShoppingListSummary: Identifiable {
    var displayName: String {
        guard let name, !name.isEmpty else { return "Untitled list" }
        return name
    }
}

extension Components.Schemas.IngredientFoodSubstitution: Identifiable {
    var id: String {
        "\(substituteFood?.name ?? "Alternative")-\(note ?? "")"
    }
}

extension Components.Schemas.ShoppingListItemOutOutput: Identifiable {
    var isChecked: Bool {
        checked == true
    }

    var ingredientName: String {
        if let name = food?.name.trimmingCharacters(in: .whitespacesAndNewlines), !name.isEmpty {
            return name
        }
        let displayName = display?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let strippedName = Self.strippingQuantityAndUnit(from: displayName, unitName: unit?.name)
        return strippedName.isEmpty ? (label?.name ?? "Shopping list item") : strippedName
    }

    var quantityDescription: String {
        let amount = quantity.map { String($0) } ?? ""
        let unitName = unit?.name ?? ""
        return [amount == "1" ? "" : amount, unitName].filter { !$0.isEmpty }.joined(separator: " ")
    }

    var labelName: String? {
        label?.name
    }

    var substitutions: [FoodSubstitution] {
        food?.substitutions ?? []
    }

    static func checkedUpdate(
        for item: Self
    ) throws -> Components.Schemas.ShoppingListItemUpdate {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        var update = try decoder.decode(
            Components.Schemas.ShoppingListItemUpdate.self,
            from: encoder.encode(item)
        )
        update.checked = true
        return update
    }

    private static func strippingQuantityAndUnit(from display: String, unitName: String?) -> String {
        let pattern = #"^(?:\d+\s+\d+\s*[/⁄]\s*\d+|\d+(?:\s*[/⁄]\s*\d+)?|\d*\.\d+|[½⅓⅔¼¾⅛⅜⅝⅞])(?:\s+|$)"#
        guard let quantityRange = display.range(of: pattern, options: .regularExpression) else { return display }
        let remainder = String(display[quantityRange.upperBound...]).trimmingCharacters(in: .whitespacesAndNewlines)
        let firstWord = remainder.split(whereSeparator: \.isWhitespace).first.map(String.init) ?? ""
        let knownUnits: Set<String> = [
            "bag", "bags", "bottle", "bottles", "block", "blocks", "bunch", "bunches",
            "can", "cans", "carton", "cartons", "clove", "cloves", "cup", "cups",
            "dash", "dashes", "drop", "drops", "g", "gallon", "gallons", "gram", "grams",
            "handful", "handfuls", "kg", "kilogram", "kilograms", "litre", "litres",
            "liter", "liters", "loaf", "loaves", "millilitre", "millilitres", "milliliter",
            "milliliters", "ml", "ounce", "ounces", "oz", "pack", "packs", "package",
            "packages", "piece", "pieces", "pinch", "pinches", "pint", "pints", "pound",
            "pounds", "quart", "quarts", "lb", "lbs", "slice", "slices", "sprig",
            "sprigs", "stalk", "stalks", "tbsp", "tsp", "tablespoon", "tablespoons",
            "teaspoon", "teaspoons", "tin", "tins"
        ]
        let isUnit = firstWord.caseInsensitiveCompare(unitName ?? "") == .orderedSame
            || knownUnits.contains(firstWord.lowercased())
        guard isUnit, !firstWord.isEmpty else { return remainder }
        return String(remainder.dropFirst(firstWord.count)).trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

enum ShoppingSearchURL {
    static func make(template: String, query: String) throws -> URL {
        let placeholders = ["%s", "{query}"].filter { template.components(separatedBy: $0).count == 2 }
        guard placeholders.count == 1,
              let encoded = query.addingPercentEncoding(withAllowedCharacters: CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~")) else {
            throw ConfigurationError.invalidSearchURL
        }
        let value = template.replacingOccurrences(of: placeholders[0], with: encoded)
        guard let url = URL(string: value),
              ["http", "https"].contains(url.scheme?.lowercased() ?? ""),
              url.user == nil,
              url.password == nil else {
            throw ConfigurationError.invalidSearchURL
        }
        return url
    }

    static func itemsCheckedThisSession(
        from items: [ShoppingItem],
        checkedIDs: Set<String>
    ) -> [ShoppingItem] {
        items.filter { $0.isChecked && checkedIDs.contains($0.id) }
    }
}

enum ConfigurationError: LocalizedError {
    case invalidMealieURL
    case invalidSearchURL
    case missingFields

    var errorDescription: String? {
        switch self {
        case .invalidMealieURL:
            "Enter a valid Mealie URL using HTTP or HTTPS, without credentials."
        case .invalidSearchURL:
            "Enter a valid supermarket search URL with exactly one %s or {query} placeholder."
        case .missingFields:
            "Enter the Mealie API key and a supermarket name."
        }
    }
}
