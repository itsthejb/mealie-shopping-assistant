require "json"
require "yaml"

source_path = File.expand_path("../Specs/openapi.json", __dir__)
output_path = File.expand_path("../Sources/OpenAPI/openapi.yaml", __dir__)
document = JSON.parse(File.read(source_path))

normalize = lambda do |value|
  case value
  when Hash
    value.each_value { |child| normalize.call(child) }
    if value["anyOf"].is_a?(Array)
      branches = value["anyOf"].reject do |branch|
        branch.is_a?(Hash) && branch["type"] == "null"
      end
      raise "Cannot remove all anyOf branches" if branches.empty?

      if branches.length == 1
        value.delete("anyOf")
        branches.first.each { |key, child| value[key] = child }
      else
        value["anyOf"] = branches
      end
    end
  when Array
    value.each { |child| normalize.call(child) }
  end
  value
end

# Swift OpenAPI Generator does not currently translate JSON Schema's null branch;
# optional properties already retain nullable response semantics in generated Swift.
normalized_document = normalize.call(document)
File.write(output_path, YAML.dump(normalized_document, line_width: -1))
