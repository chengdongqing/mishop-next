export interface TeeinblueImportCounts {
  artworks: number;
  templates: number;
  layers: number;
  products: number;
  variants: number;
  mockups: number;
  categories: number;
  options: number;
}

export interface TeeinblueImportWarning {
  code: string;
  item: string;
  message: string;
}

export interface TeeinblueCommitResult {
  campaignId: number;
  artworkIds: number[];
  productIds: number[];
  categoryIds: number[];
  reused: boolean;
  repair?: {
    layersFixed: number;
    fontsFixed: number;
    optionFixed: number;
    conditionFixed: number;
    mockupsFixed: number;
    productsFixed: number;
  };
  counts: TeeinblueImportCounts;
  warnings: TeeinblueImportWarning[];
}

export interface TeeinblueJobInput {
  sourceUrl: string;
  categoryId: number;
  downloadAssets?: boolean;
}

export type TeeinblueJobStatus = "queued" | "running" | "completed" | "failed";
export type TeeinblueJobPhase =
  | "queued"
  | "fetching"
  | "mapping"
  | "assets"
  | "saving"
  | "completed"
  | "failed";

export interface TeeinblueImportJob extends TeeinblueJobInput {
  downloadAssets: boolean;
  repairOfJobId?: number;
  id: number;
  status: TeeinblueJobStatus;
  phase: TeeinblueJobPhase;
  progress: number;
  assetProgress?: { processed: number; total: number; succeeded: number };
  createdAt: string;
  updatedAt: string;
  result?: TeeinblueCommitResult;
  error?: string;
}
