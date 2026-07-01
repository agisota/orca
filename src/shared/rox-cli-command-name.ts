export function getRoxCliCommandNameForPlatform(platform: NodeJS.Platform): string {
  if (platform === 'linux') {
    return 'rox-ide'
  }
  if (platform === 'win32') {
    return 'rox.cmd'
  }
  return 'rox'
}
