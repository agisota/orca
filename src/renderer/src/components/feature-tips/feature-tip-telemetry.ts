import { track } from '@/lib/telemetry'
import type { EventProps } from '../../../../shared/telemetry-events'

export type RoxCliFeatureTipSource = EventProps<'rox_cli_feature_tip_shown'>['source']
export type RoxCliFeatureTipSetupResult = EventProps<'rox_cli_feature_tip_setup_result'>['result']
export type CmdJPaletteFeatureTipSource = EventProps<'cmd_j_palette_feature_tip_shown'>['source']

export function getRoxCliFeatureTipTelemetrySource(value: unknown): RoxCliFeatureTipSource {
  return value === 'app_open' ? 'app_open' : 'manual'
}

export function trackRoxCliFeatureTipShown(source: RoxCliFeatureTipSource): void {
  track('rox_cli_feature_tip_shown', { source })
}

export function trackRoxCliFeatureTipSetupClicked(source: RoxCliFeatureTipSource): void {
  track('rox_cli_feature_tip_setup_clicked', { source })
}

export function trackRoxCliFeatureTipSetupResult(
  source: RoxCliFeatureTipSource,
  result: RoxCliFeatureTipSetupResult
): void {
  track('rox_cli_feature_tip_setup_result', { source, result })
}

export function trackCmdJPaletteFeatureTipShown(source: CmdJPaletteFeatureTipSource): void {
  track('cmd_j_palette_feature_tip_shown', { source })
}

export function trackCmdJPaletteFeatureTipAcknowledged(source: CmdJPaletteFeatureTipSource): void {
  track('cmd_j_palette_feature_tip_acknowledged', { source })
}
