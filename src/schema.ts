import type {
  SchemaDefinition,
  SchemaValidationResult
} from "./types.js";

export class MemorySchema {
  private readonly schemas = new Map<string, SchemaDefinition>();

  defineSchema(name: string, definition: SchemaDefinition): void {
    if (!name.trim()) {
      throw new Error("Schema name is required");
    }

    if (!definition.required || definition.required.length === 0) {
      throw new Error("Schema must define at least one required field");
    }

    this.schemas.set(name, {
      required: [...definition.required],
      optional: [...(definition.optional ?? [])]
    });
  }

  validate(content: string, schemaName: string): SchemaValidationResult {
    const schema = this.schemas.get(schemaName);
    if (!schema) {
      throw new Error(`Unknown schema: ${schemaName}`);
    }

    const parsed = JSON.parse(content) as Record<string, unknown>;
    const keys = new Set(Object.keys(parsed));
    const allowed = new Set([...schema.required, ...(schema.optional ?? [])]);
    const missing = schema.required.filter((field) => !keys.has(field));
    const unexpected = [...keys].filter((field) => !allowed.has(field));

    return {
      valid: missing.length === 0,
      missing,
      unexpected
    };
  }

  hasSchema(schemaName: string): boolean {
    return this.schemas.has(schemaName);
  }

  listSchemas(): Record<string, SchemaDefinition> {
    return Object.fromEntries(this.schemas.entries());
  }
}
