import Foundation

struct ShoppingListSummary: Decodable, Identifiable, Hashable {
    let id: String
    let name: String?

    var displayName: String {
        guard let name, !name.isEmpty else { return "Untitled list" }
        return name
    }
}

struct FoodSubstitution: Decodable, Hashable, Identifiable {
    let substituteFood: SubstituteFood?
    let note: String?

    var id: String { "\(substituteFood?.name ?? "Alternative")-\(note ?? "")" }
}

struct SubstituteFood: Decodable, Hashable {
    let name: String
}

struct ShoppingFood: Codable, Hashable {
    let name: String?
    let substitutions: [FoodSubstitution]?
    private let rawValue: JSONValue

    private enum CodingKeys: String, CodingKey {
        case name
        case substitutions
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        name = try container.decodeIfPresent(String.self, forKey: .name)
        substitutions = try container.decodeIfPresent([FoodSubstitution].self, forKey: .substitutions)
        rawValue = try JSONValue(from: decoder)
    }

    func encode(to encoder: Encoder) throws {
        try rawValue.encode(to: encoder)
    }

    func hash(into hasher: inout Hasher) {
        hasher.combine(rawValue)
    }

    static func == (lhs: Self, rhs: Self) -> Bool {
        lhs.rawValue == rhs.rawValue
    }
}

struct ShoppingItem: Decodable, Identifiable, Hashable {
    let id: String
    let shoppingListId: String?
    let checked: Bool
    let position: Int?
    let quantity: JSONValue?
    let foodId: String?
    let labelId: String?
    let unitId: String?
    let extras: JSONValue?
    let food: ShoppingFood?
    let unit: JSONValue?
    let label: JSONValue?
    let referencedRecipe: JSONValue?
    let note: String?
    let display: String?
    let recipeReferences: JSONValue?

    var ingredientName: String {
        if let name = food?.name?.trimmingCharacters(in: .whitespacesAndNewlines), !name.isEmpty {
            return name
        }
        let displayName = display?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let strippedName = ShoppingItem.strippingQuantityAndUnit(
            from: displayName,
            unitName: unit?.objectValue?["name"]?.stringValue
        )
        return strippedName.isEmpty ? (labelName ?? "Shopping list item") : strippedName
    }

    var quantityDescription: String {
        let amount: String
        switch quantity {
        case .number(let value):
            amount = String(value)
        case .string(let value):
            amount = value
        default:
            amount = ""
        }
        let unitName = unit?.objectValue?["name"]?.stringValue ?? ""
        return [amount == "1" ? "" : amount, unitName].filter { !$0.isEmpty }.joined(separator: " ")
    }

    var labelName: String? {
        label?.objectValue?["name"]?.stringValue
    }

    var substitutions: [FoodSubstitution] {
        food?.substitutions ?? []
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

struct ShoppingItemUpdate: Encodable {
    let shoppingListId: String?
    let checked: Bool
    let position: Int?
    let quantity: JSONValue?
    let foodId: String?
    let labelId: String?
    let unitId: String?
    let extras: JSONValue?
    let food: ShoppingFood?
    let unit: JSONValue?
    let referencedRecipe: JSONValue?
    let note: String?
    let display: String?
    let recipeReferences: JSONValue?

    init(item: ShoppingItem) {
        shoppingListId = item.shoppingListId
        checked = true
        position = item.position
        quantity = item.quantity
        foodId = item.foodId
        labelId = item.labelId
        unitId = item.unitId
        extras = item.extras
        food = item.food
        unit = item.unit
        referencedRecipe = item.referencedRecipe
        note = item.note
        display = item.display
        recipeReferences = item.recipeReferences
    }

    private enum CodingKeys: String, CodingKey {
        case shoppingListId, checked, position, quantity, foodId, labelId, unitId
        case extras, food, unit, referencedRecipe, note, display, recipeReferences
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(shoppingListId, forKey: .shoppingListId)
        try container.encode(checked, forKey: .checked)
        try container.encode(position, forKey: .position)
        try container.encode(quantity, forKey: .quantity)
        try container.encode(foodId, forKey: .foodId)
        try container.encode(labelId, forKey: .labelId)
        try container.encode(unitId, forKey: .unitId)
        try container.encode(extras, forKey: .extras)
        try container.encode(food, forKey: .food)
        try container.encode(unit, forKey: .unit)
        try container.encode(referencedRecipe, forKey: .referencedRecipe)
        try container.encode(note, forKey: .note)
        try container.encode(display, forKey: .display)
        try container.encode(recipeReferences, forKey: .recipeReferences)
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
        items.filter { $0.checked && checkedIDs.contains($0.id) }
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
