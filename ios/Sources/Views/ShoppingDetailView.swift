import SwiftUI
import WebKit

struct ShoppingDetailView: View {
    @ObservedObject var model: ShoppingViewModel
    let showSettings: () -> Void
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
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
        Group {
            if horizontalSizeClass == .regular {
                HStack(spacing: 0) {
                    shoppingControls
                        .frame(width: 360)
                    Divider()
                    supermarketBrowser
                }
            } else {
                VStack(spacing: 0) {
                    shoppingControls
                        .frame(maxHeight: 360)
                    Divider()
                    supermarketBrowser
                }
            }
        }
    }

    private var shoppingControls: some View {
        ShoppingControlsView(model: model, reduceMotion: reduceMotion)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color(uiColor: .secondarySystemBackground))
    }

    private var supermarketBrowser: some View {
        SupermarketWebView(url: model.searchURL)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .accessibilityLabel("\(model.supermarketName) search results")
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
            .disabled(model.isBusy || !model.isConfigured)
        }
    }
}

private struct ShoppingControlsView: View {
    @ObservedObject var model: ShoppingViewModel
    let reduceMotion: Bool

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text(model.statusMessage)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, alignment: .leading)

                    if let item = model.currentItem {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Item \(model.itemNumber) of \(model.itemCount)")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary)
                            ProgressView(value: Double(model.itemNumber), total: Double(max(model.itemCount, 1)))
                            Text(item.ingredientName.isEmpty ? "Shopping list item" : item.ingredientName)
                                .font(.title2.weight(.bold))
                                .fixedSize(horizontal: false, vertical: true)
                            if !item.quantityDescription.isEmpty {
                                Text(item.quantityDescription)
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            }
                            if let label = item.labelName, !label.isEmpty {
                                Text(label)
                                    .font(.caption.weight(.medium))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 5)
                                    .background(.tint.opacity(0.12), in: Capsule())
                            }
                            if let note = item.note, !note.isEmpty {
                                Text(note)
                                    .font(.body)
                            }
                        }
                        .padding(16)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(.background, in: RoundedRectangle(cornerRadius: 16))

                        if !item.substitutions.isEmpty {
                            VStack(alignment: .leading, spacing: 10) {
                                Text("Substitutions")
                                    .font(.headline)
                                ForEach(item.substitutions) { substitution in
                                    HStack {
                                        VStack(alignment: .leading, spacing: 3) {
                                            Text(substitution.substituteFood?.name ?? "Alternative")
                                                .font(.subheadline.weight(.medium))
                                            if let note = substitution.note, !note.isEmpty {
                                                Text(note)
                                                    .font(.caption)
                                                    .foregroundStyle(.secondary)
                                            }
                                        }
                                        Spacer()
                                        Button("Search") {
                                            model.searchSubstitution(substitution)
                                        }
                                        .buttonStyle(.bordered)
                                    }
                                    .padding(12)
                                    .background(.background, in: RoundedRectangle(cornerRadius: 12))
                                }
                            }
                        }
                    }
                }
                .padding(16)
            }
            HStack(spacing: 12) {
                Button("Done", systemImage: "stop.fill") {
                    model.endShopping()
                }
                .buttonStyle(.borderless)
                .disabled(model.isBusy || model.currentItem == nil)
                Button("Skip it", systemImage: "forward.fill") {
                    Task { await model.skipCurrentItem(reduceMotion: reduceMotion) }
                }
                .buttonStyle(.bordered)
                .disabled(model.isBusy || model.currentItem == nil)
                Spacer(minLength: 0)
                Button("Got it", systemImage: "checkmark") {
                    Task { await model.markCurrentItem(reduceMotion: reduceMotion) }
                }
                .buttonStyle(.borderedProminent)
                .disabled(model.isBusy || model.currentItem == nil)
            }
            .padding(16)
            .background(.bar)
        }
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
