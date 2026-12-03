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

            Section("Supermarket") {
                TextField("Supermarket name", text: $model.supermarketName)
                TextField("Search URL with %s or {query}", text: $model.searchURLTemplate)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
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
