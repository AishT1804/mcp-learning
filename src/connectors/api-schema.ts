import axios from "axios";
import * as fs from "fs";
import * as path from "path";

interface ApiEndpoint {
  path: string;
  method: string;
  summary: string;
  parameters: Array<{
    name: string;
    in: string;
    required: boolean;
    type: string;
  }>;
  responses: Record<string, { description: string }>;
  tags: string[];
}

interface ApiSchema {
  serviceName: string;
  version: string;
  baseUrl: string;
  endpoints: ApiEndpoint[];
  models: Record<string, any>;
}

interface ServiceCatalogEntry {
  name: string;
  description: string;
  owner: string;
  status: "active" | "deprecated" | "beta";
  apiSchemaUrl: string;
  dependencies: string[];
  consumers: string[];
}

export class ApiSchemaConnector {
  private specsPath: string;
  private catalogUrl: string;
  private catalogApiKey: string;

  constructor() {
    this.specsPath = process.env.OPENAPI_SPECS_PATH || "./api-specs";
    this.catalogUrl = process.env.SERVICE_CATALOG_URL || "";
    this.catalogApiKey = process.env.SERVICE_CATALOG_API_KEY || "";
  }

  async getCatalog(): Promise<ServiceCatalogEntry[]> {
    try {
      if (this.catalogUrl) {
        const response = await axios.get(`${this.catalogUrl}/services`, {
          headers: { "X-API-Key": this.catalogApiKey },
        });
        return response.data;
      }

      // Fall back to local specs directory
      return this.getLocalCatalog();
    } catch (error) {
      console.error("Error fetching service catalog:", error);
      return this.getLocalCatalog();
    }
  }

  private async getLocalCatalog(): Promise<ServiceCatalogEntry[]> {
    const catalog: ServiceCatalogEntry[] = [];

    try {
      if (fs.existsSync(this.specsPath)) {
        const files = fs.readdirSync(this.specsPath);
        
        for (const file of files) {
          if (file.endsWith(".json") || file.endsWith(".yaml") || file.endsWith(".yml")) {
            const serviceName = path.basename(file, path.extname(file));
            catalog.push({
              name: serviceName,
              description: `API specification for ${serviceName}`,
              owner: "Unknown",
              status: "active",
              apiSchemaUrl: path.join(this.specsPath, file),
              dependencies: [],
              consumers: [],
            });
          }
        }
      }
    } catch (error) {
      console.error("Error reading local specs:", error);
    }

    return catalog;
  }

  async getSchema(serviceName: string): Promise<ApiSchema | null> {
    try {
      // Try remote catalog first
      if (this.catalogUrl) {
        const response = await axios.get(
          `${this.catalogUrl}/services/${serviceName}/schema`,
          { headers: { "X-API-Key": this.catalogApiKey } }
        );
        return this.parseOpenApiSpec(serviceName, response.data);
      }

      // Fall back to local file
      return this.getLocalSchema(serviceName);
    } catch (error) {
      console.error(`Error fetching schema for ${serviceName}:`, error);
      return this.getLocalSchema(serviceName);
    }
  }

  private async getLocalSchema(serviceName: string): Promise<ApiSchema | null> {
    const possibleFiles = [
      `${serviceName}.json`,
      `${serviceName}.yaml`,
      `${serviceName}.yml`,
      `${serviceName}-openapi.json`,
      `${serviceName}-swagger.json`,
    ];

    for (const file of possibleFiles) {
      const filePath = path.join(this.specsPath, file);
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, "utf-8");
        const spec = JSON.parse(content);
        return this.parseOpenApiSpec(serviceName, spec);
      }
    }

    return null;
  }

  private parseOpenApiSpec(serviceName: string, spec: any): ApiSchema {
    const endpoints: ApiEndpoint[] = [];

    const paths = spec.paths || {};
    for (const [pathStr, methods] of Object.entries(paths)) {
      for (const [method, details] of Object.entries(methods as Record<string, any>)) {
        if (["get", "post", "put", "patch", "delete"].includes(method)) {
          endpoints.push({
            path: pathStr,
            method: method.toUpperCase(),
            summary: details.summary || details.description || "",
            parameters: (details.parameters || []).map((p: any) => ({
              name: p.name,
              in: p.in,
              required: p.required || false,
              type: p.schema?.type || p.type || "string",
            })),
            responses: details.responses || {},
            tags: details.tags || [],
          });
        }
      }
    }

    return {
      serviceName,
      version: spec.info?.version || "1.0.0",
      baseUrl: spec.servers?.[0]?.url || "",
      endpoints,
      models: spec.components?.schemas || spec.definitions || {},
    };
  }

  async findAffectedEndpoints(changeDescription: string): Promise<ApiEndpoint[]> {
    const affected: ApiEndpoint[] = [];
    const catalog = await this.getCatalog();

    for (const service of catalog) {
      const schema = await this.getSchema(service.name);
      if (!schema) continue;

      for (const endpoint of schema.endpoints) {
        const searchText = `${endpoint.path} ${endpoint.summary} ${endpoint.tags.join(" ")}`.toLowerCase();
        if (searchText.includes(changeDescription.toLowerCase())) {
          affected.push(endpoint);
        }
      }
    }

    return affected;
  }

  async getServiceDependencies(serviceName: string): Promise<{
    upstream: string[];
    downstream: string[];
  }> {
    const catalog = await this.getCatalog();
    const service = catalog.find((s) => s.name === serviceName);

    if (!service) {
      return { upstream: [], downstream: [] };
    }

    return {
      upstream: service.dependencies,
      downstream: service.consumers,
    };
  }
}
