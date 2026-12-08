import SwiftUI

struct SettingsView: View {
    @ObservedObject var model: ShoppingViewModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Form {
            Section("Mealie") {
                TextField("Base URL", text: $model.mealieURL)
                    .textContentType(.URL)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                SecureField("API key", text: $model.apiKey)
                    .textContentType(.password)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                Text("Your API key is stored in Apple Keychain.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }

            Section {
                ForEach($model.supermarkets) { $supermarket in
                    VStack(alignment: .leading, spacing: 8) {
                        TextField("Supermarket name", text: $supermarket.name)
                        TextField("Search URL with %s or {query}", text: $supermarket.searchURLTemplate)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        Button("Remove \(supermarket.name.isEmpty ? "supermarket" : supermarket.name)", role: .destructive) {
                            model.removeSupermarket(id: supermarket.id)
                        }
                    }
                    .padding(.vertical, 4)
                }

                Button("Add supermarket", systemImage: "plus") {
                    model.addSupermarket()
                }
            } header: {
                Text("Supermarkets")
            } footer: {
                Text("Use exactly one %s or {query} placeholder in each search URL. You can save without a supermarket, but shopping stays disabled until one is configured.")
            }

            Section {
                Text("Searches open in the built-in browser. Choose and add products yourself; the app never automates a cart.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }

            if let error = model.errorMessage {
                Section {
                    Label(error, systemImage: "exclamationmark.triangle.fill")
                        .foregroundStyle(.red)
                }
            }
        }
        .navigationTitle("Settings")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button("Cancel") { dismiss() }
            }
            ToolbarItem(placement: .confirmationAction) {
                Button("Save") {
                    Task {
                        if await model.saveSettings() {
                            dismiss()
                        }
                    }
                }
                .disabled(model.isBusy)
            }
        }
    }
}
