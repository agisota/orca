// swift-tools-version: 6.0

import PackageDescription

let package = Package(
    name: "RoxComputerUseMacOS",
    platforms: [
        .macOS(.v14)
    ],
    products: [
        .library(
            name: "RoxComputerUseMacOSCore",
            targets: ["RoxComputerUseMacOSCore"]
        ),
        .executable(
            name: "rox-computer-use-macos",
            targets: ["RoxComputerUseMacOS"]
        )
    ],
    targets: [
        .target(
            name: "RoxComputerUseMacOSCore",
            path: "Sources/RoxComputerUseMacOSCore"
        ),
        .executableTarget(
            name: "RoxComputerUseMacOS",
            dependencies: ["RoxComputerUseMacOSCore"],
            path: "Sources/RoxComputerUseMacOS"
        ),
        .testTarget(
            name: "RoxComputerUseMacOSTests",
            dependencies: ["RoxComputerUseMacOSCore"],
            path: "Tests/RoxComputerUseMacOSTests"
        )
    ]
)
