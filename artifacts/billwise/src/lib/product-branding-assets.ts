export function productBrandingAssetUrl(assetName: string, basePath: string): string {
  const normalizedBasePath = basePath.endsWith("/") ? basePath : `${basePath}/`;
  return `${normalizedBasePath}${assetName.replace(/^\/+/, "")}`;
}
