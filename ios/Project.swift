import ProjectDescription

let project = Project(
    name: "MealieShoppingAssistant",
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
            sources: ["Sources/**"],
            resources: ["Resources/**"],
            dependencies: []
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
