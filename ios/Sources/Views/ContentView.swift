import SwiftUI

struct ContentView: View {
    @StateObject private var model = ShoppingViewModel()
    @State private var showingSettings = false
    @AppStorage("hasPresentedInitialSettings") private var hasPresentedInitialSettings = false

    private var selectedList: ShoppingListSummary? {
        model.lists.first { $0.id == model.selectedListID }
    }

    var body: some View {
        NavigationSplitView {
            List(selection: Binding(
                get: { model.selectedListID.isEmpty ? nil : model.selectedListID },
                set: { model.selectList($0 ?? "") }
            )) {
                ForEach(model.lists) { list in
                    Label(list.displayName, systemImage: "list.bullet")
                        .tag(list.id)
                }
            }
            .refreshable {
                await model.loadLists()
            }
            .navigationTitle("Shopping Lists")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button {
                        Task { await model.loadLists() }
                    } label: {
                        Label("Refresh lists", systemImage: "arrow.clockwise")
                    }
                    .disabled(model.isBusy)
                }
                ToolbarItem(placement: .secondaryAction) {
                    Button {
                        showingSettings = true
                    } label: {
                        Label("Settings", systemImage: "gearshape")
                    }
                }
            }
        } detail: {
            NavigationStack {
                ShoppingDetailView(model: model) {
                    showingSettings = true
                }
                    .navigationTitle(selectedList?.displayName ?? "Mealie Shopping")
                    .navigationBarTitleDisplayMode(.inline)
            }
        }
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button {
                    showingSettings = true
                } label: {
                    Label("Settings", systemImage: "gearshape")
                }
            }
        }
        .task {
            if !hasPresentedInitialSettings {
                hasPresentedInitialSettings = true
                if !model.isConfigured {
                    showingSettings = true
                }
            }
            await model.loadLists()
        }
        .sheet(isPresented: $showingSettings) {
            NavigationStack {
                SettingsView(model: model)
            }
        }
        .alert("Mealie Shopping", isPresented: Binding(
            get: { model.errorMessage != nil },
            set: { if !$0 { model.dismissError() } }
        )) {
            Button("OK", role: .cancel) { model.dismissError() }
        } message: {
            Text(model.errorMessage ?? "")
        }
    }
}
