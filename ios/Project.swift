import ProjectDescription

let project = Project(
    name: "MealieShoppingAssistant",
    packages: [
        .remote(
            url: "https://github.com/apple/swift-openapi-generator",
            requirement: .upToNextMajor(from: "1.14.4")
        ),
        .remote(
            url: "https://github.com/apple/swift-openapi-runtime",
            requirement: .upToNextMajor(from: "1.13.4")
        ),
        .remote(
            url: "https://github.com/apple/swift-openapi-urlsession",
            requirement: .upToNextMajor(from: "1.4.0")
        ),
        .remote(
            url: "https://github.com/apple/swift-http-types",
            requirement: .upToNextMajor(from: "1.8.0")
        )
    ],
    settings: .settings(base: [
        "ASSETCATALOG_COMPILER_GENERATE_SWIFT_ASSET_SYMBOL_EXTENSIONS": "YES",
        "DEVELOPMENT_TEAM": "93N4FPK7DX",
        "EAGER_COMPILATION_ALLOW_SCRIPTS": "NO",
        "ENABLE_STRING_CATALOG_SYMBOL_GENERATION": "YES",
        "ENABLE_USER_SCRIPT_SANDBOXING": "YES"
    ]),
    targets: [
        .target(
            name: "MealieShoppingAssistant",
            destinations: .iOS,
            product: .app,
            bundleId: "com.itsthejb.MealieShoppingAssistant",
            deploymentTargets: .iOS("27.0"),
            infoPlist: .extendingDefault(with: [
                "UILaunchScreen": .dictionary([
                    "UIImageName": .string("LaunchLogo"),
                    "UIColorName": .string("LaunchBackground")
                ])
            ]),
            sources: ["Sources/**/*.swift"],
            resources: ["Resources/**", "Sources/OpenAPI/**"],
            dependencies: [
                .package(product: "OpenAPIRuntime", type: .runtime),
                .package(product: "OpenAPIURLSession", type: .runtime),
                .package(product: "HTTPTypes", type: .runtime),
                .package(product: "OpenAPIGenerator", type: .plugin)
            ]
        ),
        .target(
            name: "MealieShoppingAssistantTests",
            destinations: .iOS,
            product: .unitTests,
            bundleId: "com.itsthejb.MealieShoppingAssistantTests",
            deploymentTargets: .iOS("27.0"),
            sources: ["Tests/**"],
            dependencies: [.target(name: "MealieShoppingAssistant")]
        )
    ]
)
