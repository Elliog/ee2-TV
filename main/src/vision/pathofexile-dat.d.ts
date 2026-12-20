// The package's own types sit behind its "exports" map, which this project's
// "node" module resolution does not read; the part used here.
declare module "pathofexile-dat/bundles.js" {
  export const BUNDLES_DIR: string;
  export class FileLoader {
    static create(loader: {
      fetchFile: (name: string) => Promise<Uint8Array>;
    }): Promise<FileLoader>;
    getFileContents(path: string): Promise<Uint8Array>;
  }
}
