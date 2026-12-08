import SwiftUI
import WebKit

struct ShoppingDetailView: View {
    @ObservedObject var model: ShoppingViewModel
    let showSettings: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var celebrationVisible = false

    var body: some View {
        Group {
            if model.selectedListID.isEmpty {
                emptySelection
            } else if model.isShopping {
                shoppingWorkspace
            } else {
                readyToShop
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .toolbar {
            if model.isShopping {
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Button("Got it", systemImage: "checkmark") {
                            Task { await model.markCurrentItem(reduceMotion: reduceMotion) }
                        }
                        .disabled(model.isBusy || model.currentItem == nil)

                        Button("Skip it", systemImage: "forward.fill") {
                            Task { await model.skipCurrentItem(reduceMotion: reduceMotion) }
                        }
                        .disabled(model.isBusy || model.currentItem == nil)

                        Button("Done", systemImage: "stop.fill", role: .destructive) {
                            model.endShopping()
                        }
                        .disabled(model.isBusy)
                    } label: {
                        Label("Shopping actions", systemImage: "ellipsis")
                            .labelStyle(.iconOnly)
                    }
                }
            }
        }
        .overlay(alignment: .top) {
            if celebrationVisible {
                Label("Shopping list complete!", systemImage: "party.popper.fill")
                    .font(.headline)
                    .padding(.horizontal, 18)
                    .padding(.vertical, 12)
                    .background(.regularMaterial, in: Capsule())
                    .shadow(radius: 8)
                    .padding(.top, 8)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .onChange(of: model.celebrationCount) { oldValue, newValue in
            guard newValue > oldValue else { return }
            withAnimation(.spring(response: 0.45, dampingFraction: 0.75)) {
                celebrationVisible = true
            }
            Task {
                try? await Task.sleep(for: .seconds(3))
                withAnimation(.easeOut(duration: 0.25)) {
                    celebrationVisible = false
                }
            }
        }
        .sensoryFeedback(.success, trigger: model.celebrationCount)
        .confirmationDialog(
            "Shopping session complete",
            isPresented: $model.showCompletionDialog,
            titleVisibility: .visible
        ) {
            if model.sessionCheckedItemCount > 0 {
                Button(
                    "Delete \(model.sessionCheckedItemCount) checked item(s) from Mealie",
                    role: .destructive
                ) {
                    Task { await model.deleteCheckedItems() }
                }
            }
            Button("Keep checked items", role: .cancel) {
                model.keepCheckedItems()
            }
        } message: {
            Text(model.sessionCheckedItemCount == 0
                ? "No items were checked during this session."
                : "Delete only the items you checked during this session?")
        }
    }

    private var shoppingWorkspace: some View {
        VStack(spacing: 0) {
            supermarketBrowser
            Divider()
            shoppingControls
        }
    }

    private var shoppingControls: some View {
        ShoppingControlsView(model: model, reduceMotion: reduceMotion)
            .frame(maxWidth: .infinity)
            .background(Color(uiColor: .secondarySystemBackground))
    }

    private var supermarketBrowser: some View {
        SupermarketWebView(url: model.searchURL)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .accessibilityLabel("\(model.shoppingSupermarket?.name ?? "Supermarket") search results")
    }

    private var emptySelection: some View {
        ContentUnavailableView {
            Label("Choose a shopping list", systemImage: "list.bullet")
        } description: {
            Text(model.isConfigured
                ? "Select a list from the sidebar to get started."
                : "Configure Mealie and your supermarket before you start.")
        } actions: {
            Button("Settings", action: showSettings)
        }
    }

    private var readyToShop: some View {
        VStack(spacing: 16) {
            if model.supermarkets.isEmpty {
                VStack(spacing: 8) {
                    Label("No supermarkets configured", systemImage: "storefront")
                        .foregroundStyle(.secondary)
                    Button("Open Settings", action: showSettings)
                        .buttonStyle(.bordered)
                }
            } else {
                Picker(
                    "Supermarket",
                    selection: Binding(
                        get: { model.selectedSupermarketID },
                        set: { model.selectSupermarket($0) }
                    )
                ) {
                    ForEach(model.supermarkets) { supermarket in
                        Text(supermarket.name).tag(supermarket.id)
                    }
                }
                .pickerStyle(.menu)
            }

            ContentUnavailableView {
                Label("Ready to shop", systemImage: "basket")
            } description: {
                Text("\(model.statusMessage) Unchecked ingredients are searched in the supermarket browser; you choose and add products yourself.")
            } actions: {
                Button {
                    Task { await model.startShopping() }
                } label: {
                    if model.isBusy {
                        ProgressView()
                    } else {
                        Text("Start shopping")
                    }
                }
                .buttonStyle(.borderedProminent)
                .disabled(model.isBusy || !model.isConfigured || model.selectedSupermarket == nil)
            }
        }
    }
}

private struct ShoppingControlsView: View {
    @ObservedObject var model: ShoppingViewModel
    let reduceMotion: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let item = model.currentItem {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(item.ingredientName.isEmpty ? "Shopping list item" : item.ingredientName)
                        .font(.headline)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)

                    if !item.quantityDescription.isEmpty {
                        Text(item.quantityDescription)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }

                    Text("\(model.itemNumber)/\(model.itemCount)")
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(.secondary)
                }

                ProgressView(
                    value: Double(model.itemNumber),
                    total: Double(max(model.itemCount, 1))
                )
                .controlSize(.mini)

                if item.labelName != nil || item.note != nil {
                    HStack(spacing: 6) {
                        if let label = item.labelName, !label.isEmpty {
                            Text(label)
                                .font(.caption2.weight(.medium))
                                .padding(.horizontal, 7)
                                .padding(.vertical, 3)
                                .background(.tint.opacity(0.12), in: Capsule())
                        }
                        if let note = item.note, !note.isEmpty {
                            Text(note)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                        }
                    }
                }

                if !item.substitutions.isEmpty {
                    ScrollView(.horizontal) {
                        HStack(spacing: 8) {
                            ForEach(item.substitutions) { substitution in
                                Button {
                                    model.searchSubstitution(substitution)
                                } label: {
                                    Text(substitution.substituteFood?.name ?? "Alternative")
                                        .font(.caption)
                                        .lineLimit(1)
                                        .padding(.horizontal, 9)
                                        .padding(.vertical, 5)
                                        .background(.background, in: Capsule())
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel(
                                    "Search substitution \(substitution.substituteFood?.name ?? "Alternative")"
                                )
                            }
                        }
                    }
                    .scrollIndicators(.hidden)
                }
            }

            Text(model.statusMessage)
                .font(.caption2)
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
    }
}

private struct SupermarketWebView: UIViewRepresentable {
    let url: URL?

    func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView(frame: .zero)
        view.allowsBackForwardNavigationGestures = true
        return view
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        guard let url, context.coordinator.loadedURL != url else { return }
        context.coordinator.loadedURL = url
        webView.load(URLRequest(url: url))
    }

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    final class Coordinator {
        var loadedURL: URL?
    }
}
