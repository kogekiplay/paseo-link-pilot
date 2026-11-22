import { useSettings, useTranslation, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon, SettingsCard, SettingsSection } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Pressable, Text, View, type TextStyle, type ViewStyle } from "react-native";
import {
  preferences,
  valuesSchema,
  type Destination,
  type LinkPreferences,
} from "../shared/preferences";
import { messages } from "./messages";

const DEFAULT_PREFERENCES: LinkPreferences = valuesSchema.parse({});

interface DestinationOption {
  readonly value: Destination;
  readonly label: string;
  readonly icon: "PanelsTopLeft" | "ExternalLink";
}

interface DestinationSegmentedControlProps {
  readonly label: string;
  readonly value: Destination;
  readonly options: readonly DestinationOption[];
  readonly disabled: boolean;
  readonly compact: boolean;
  readonly testID: string;
  readonly colors: PluginSurfaceProps["theme"]["colors"];
  readonly onChange: (value: Destination) => void;
}

function DestinationSegmentedControl({
  label,
  value,
  options,
  disabled,
  compact,
  testID,
  colors,
  onChange,
}: DestinationSegmentedControlProps) {
  const styles = useMemo(
    () => ({
      track: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        padding: 3,
        gap: 3,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface2,
        opacity: disabled ? 0.6 : 1,
        width: compact ? ("100%" as const) : undefined,
      } satisfies ViewStyle,
      segmentBase: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        gap: 6,
        minHeight: compact ? 38 : 32,
        paddingHorizontal: compact ? 12 : 11,
        paddingVertical: 6,
        borderRadius: 6,
        flex: compact ? 1 : undefined,
      } satisfies ViewStyle,
      segmentActive: {
        backgroundColor: colors.accent,
      } satisfies ViewStyle,
      segmentPressed: {
        backgroundColor: colors.surface1,
        opacity: 0.85,
      } satisfies ViewStyle,
      labelActive: {
        color: colors.accentForeground,
        fontSize: 13,
        fontWeight: "600" as const,
      } satisfies TextStyle,
      labelInactive: {
        color: colors.foregroundMuted,
        fontSize: 13,
        fontWeight: "500" as const,
      } satisfies TextStyle,
    }),
    [colors, compact, disabled],
  );

  return (
    <View
      style={styles.track}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      testID={testID}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            onPress={() => {
              if (!selected) onChange(option.value);
            }}
            testID={`${testID}-${option.value}`}
            style={({ pressed }) => [
              styles.segmentBase,
              selected ? styles.segmentActive : pressed && !disabled ? styles.segmentPressed : null,
            ]}
          >
            <Icon
              name={option.icon}
              size={14}
              color={selected ? colors.accentForeground : colors.foregroundMuted}
            />
            <Text numberOfLines={1} style={selected ? styles.labelActive : styles.labelInactive}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function LinkSettings({ theme, layout, host }: PluginSurfaceProps) {
  const settings = useSettings(preferences);
  const { t } = useTranslation(messages);
  const { colors } = theme;
  const compact = layout.compact;

  const options: readonly DestinationOption[] = useMemo(
    () => [
      { value: "in-app", label: t("inApp"), icon: "PanelsTopLeft" },
      { value: "external", label: t("external"), icon: "ExternalLink" },
    ],
    [t],
  );

  function saveValues(next: LinkPreferences) {
    if (settings.status !== "ready" || settings.saving) return;
    void settings.save(next, settings.revision);
  }

  function change(key: keyof LinkPreferences, value: Destination) {
    if (settings.status !== "ready" || settings.saving) return;
    if (settings.values[key] === value) return;
    saveValues({ ...settings.values, [key]: value });
  }

  const canSwap =
    settings.status === "ready" && settings.values.click !== settings.values.modifiedClick;
  const canReset =
    settings.status === "ready" &&
    (settings.values.click !== DEFAULT_PREFERENCES.click ||
      settings.values.modifiedClick !== DEFAULT_PREFERENCES.modifiedClick);
  const showQuickActions = canSwap || canReset;

  const destinationLabel = (destination: Destination) =>
    destination === "in-app" ? t("inApp") : t("external");

  const destinationHint = (destination: Destination) =>
    destination === "in-app" ? t("inAppHint") : t("externalHint");

  const statusDescriptor = (() => {
    if (settings.saveError) {
      return {
        icon: "AlertCircle" as const,
        iconColor: colors.statusDanger,
        text: t("unsaved"),
        textColor: colors.statusDanger,
        borderColor: colors.statusDanger,
      };
    }
    if (settings.status === "loading") {
      return {
        icon: "RefreshCw" as const,
        iconColor: colors.foregroundMuted,
        text: t("loading"),
        textColor: colors.foregroundMuted,
        borderColor: colors.border,
      };
    }
    if (settings.status === "error" || settings.status === "invalid") {
      return {
        icon: "AlertCircle" as const,
        iconColor: colors.statusDanger,
        text: t("unavailable"),
        textColor: colors.statusDanger,
        borderColor: colors.statusDanger,
      };
    }
    if (settings.saving) {
      return {
        icon: "RefreshCw" as const,
        iconColor: colors.accent,
        text: t("statusSaving"),
        textColor: colors.foreground,
        borderColor: colors.border,
      };
    }
    return {
      icon: "Check" as const,
      iconColor: colors.statusSuccess,
      text: t("statusSaved"),
      textColor: colors.foregroundMuted,
      borderColor: colors.border,
    };
  })();

  const styles = useMemo(
    () => ({
      root: {
        width: "100%" as const,
        gap: compact ? 16 : 20,
      } satisfies ViewStyle,
      overviewCard: {
        backgroundColor: colors.surface1,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        padding: compact ? 14 : 18,
        gap: 14,
      } satisfies ViewStyle,
      overviewHeader: {
        flexDirection: compact ? ("column" as const) : ("row" as const),
        alignItems: compact ? ("stretch" as const) : ("flex-start" as const),
        justifyContent: "space-between" as const,
        gap: 12,
      } satisfies ViewStyle,
      identityRow: {
        flexDirection: "row" as const,
        alignItems: "flex-start" as const,
        gap: 12,
        flex: 1,
        minWidth: 0,
      } satisfies ViewStyle,
      iconBadge: {
        width: 38,
        height: 38,
        borderRadius: 10,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        flexShrink: 0,
      } satisfies ViewStyle,
      identityCopy: {
        flex: 1,
        minWidth: 0,
        gap: 4,
      } satisfies ViewStyle,
      titleRow: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        flexWrap: "wrap" as const,
        gap: 8,
      } satisfies ViewStyle,
      pluginTitle: {
        color: colors.foreground,
        fontSize: 15,
        fontWeight: "600" as const,
        lineHeight: 20,
      } satisfies TextStyle,
      hostPill: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 5,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        borderColor: colors.border,
      } satisfies ViewStyle,
      hostPillText: {
        color: colors.foregroundMuted,
        fontSize: 11,
        fontWeight: "500" as const,
      } satisfies TextStyle,
      overviewSubtitle: {
        color: colors.foregroundMuted,
        fontSize: 13,
        lineHeight: 18,
      } satisfies TextStyle,
      statusPill: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        alignSelf: compact ? ("flex-start" as const) : ("flex-start" as const),
        gap: 6,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        flexShrink: 0,
      } satisfies ViewStyle,
      statusPillText: {
        fontSize: 12,
        fontWeight: "500" as const,
      } satisfies TextStyle,
      divider: {
        height: 1,
        backgroundColor: colors.border,
      } satisfies ViewStyle,
      overviewFooter: {
        flexDirection: compact ? ("column" as const) : ("row" as const),
        alignItems: compact ? ("stretch" as const) : ("center" as const),
        justifyContent: "space-between" as const,
        gap: 10,
      } satisfies ViewStyle,
      summaryRow: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        alignItems: "center" as const,
        gap: 8,
        flex: 1,
      } satisfies ViewStyle,
      summaryChip: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 5,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 7,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        borderColor: colors.border,
      } satisfies ViewStyle,
      summaryChipKey: {
        color: colors.foregroundMuted,
        fontSize: 12,
        fontWeight: "500" as const,
      } satisfies TextStyle,
      summaryChipValue: {
        color: colors.foreground,
        fontSize: 12,
        fontWeight: "600" as const,
      } satisfies TextStyle,
      quickActionsRow: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        flexWrap: "wrap" as const,
        gap: 8,
        flexShrink: 0,
      } satisfies ViewStyle,
      actionButton: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        gap: 6,
        minHeight: compact ? 34 : 30,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 7,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        borderColor: colors.border,
      } satisfies ViewStyle,
      actionButtonPressed: {
        backgroundColor: colors.surface0,
        opacity: 0.85,
      } satisfies ViewStyle,
      actionButtonDisabled: {
        opacity: 0.5,
      } satisfies ViewStyle,
      actionButtonText: {
        color: colors.foreground,
        fontSize: 12,
        fontWeight: "500" as const,
      } satisfies TextStyle,
      ruleRow: {
        flexDirection: compact ? ("column" as const) : ("row" as const),
        alignItems: compact ? ("stretch" as const) : ("center" as const),
        justifyContent: "space-between" as const,
        paddingHorizontal: compact ? 14 : 16,
        paddingVertical: compact ? 14 : 15,
        gap: compact ? 12 : 16,
      } satisfies ViewStyle,
      ruleCopy: {
        flex: 1,
        minWidth: 0,
        gap: 4,
      } satisfies ViewStyle,
      ruleTitleRow: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 8,
      } satisfies ViewStyle,
      ruleIconWrap: {
        width: 24,
        height: 24,
        borderRadius: 6,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        flexShrink: 0,
      } satisfies ViewStyle,
      ruleTitle: {
        color: colors.foreground,
        fontSize: 14,
        fontWeight: "600" as const,
        lineHeight: 20,
        flexShrink: 1,
      } satisfies TextStyle,
      ruleHint: {
        color: colors.foregroundMuted,
        fontSize: 12.5,
        lineHeight: 18,
      } satisfies TextStyle,
      ruleMetaHint: {
        color: colors.foregroundMuted,
        fontSize: 12,
        lineHeight: 17,
        opacity: 0.85,
      } satisfies TextStyle,
      stateRow: {
        flexDirection: compact ? ("column" as const) : ("row" as const),
        alignItems: compact ? ("flex-start" as const) : ("center" as const),
        justifyContent: "space-between" as const,
        paddingHorizontal: compact ? 14 : 16,
        paddingVertical: 15,
        gap: 12,
      } satisfies ViewStyle,
      stateLead: {
        flexDirection: "row" as const,
        alignItems: "flex-start" as const,
        gap: 10,
        flex: 1,
        minWidth: 0,
      } satisfies ViewStyle,
      stateCopy: {
        flex: 1,
        minWidth: 0,
        gap: 3,
      } satisfies ViewStyle,
      stateTitle: {
        color: colors.foreground,
        fontSize: 14,
        fontWeight: "600" as const,
      } satisfies TextStyle,
      stateDetail: {
        color: colors.foregroundMuted,
        fontSize: 12.5,
        lineHeight: 18,
      } satisfies TextStyle,
      stateErrorText: {
        color: colors.statusDanger,
        fontSize: 12.5,
        lineHeight: 18,
      } satisfies TextStyle,
      saveErrorBanner: {
        flexDirection: "row" as const,
        alignItems: "flex-start" as const,
        gap: 10,
        marginTop: 10,
        paddingHorizontal: compact ? 14 : 16,
        paddingVertical: 12,
        backgroundColor: colors.surface1,
        borderWidth: 1,
        borderColor: colors.statusDanger,
        borderRadius: 10,
      } satisfies ViewStyle,
      saveErrorTitle: {
        color: colors.statusDanger,
        fontSize: 13,
        fontWeight: "600" as const,
      } satisfies TextStyle,
      localNote: {
        paddingHorizontal: compact ? 14 : 16,
        paddingVertical: 11,
        backgroundColor: colors.surface2,
      } satisfies ViewStyle,
      localNoteText: {
        color: colors.foregroundMuted,
        fontSize: 12,
        lineHeight: 17,
      } satisfies TextStyle,
      localRow: {
        flexDirection: compact ? ("column" as const) : ("row" as const),
        alignItems: compact ? ("flex-start" as const) : ("center" as const),
        justifyContent: "space-between" as const,
        paddingHorizontal: compact ? 14 : 16,
        paddingVertical: 12,
        gap: compact ? 8 : 14,
      } satisfies ViewStyle,
      localLead: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 10,
        flex: 1,
        minWidth: 0,
      } satisfies ViewStyle,
      localCopy: {
        flex: 1,
        minWidth: 0,
        gap: 2,
      } satisfies ViewStyle,
      localActionTitle: {
        color: colors.foreground,
        fontSize: 13.5,
        fontWeight: "500" as const,
        lineHeight: 18,
      } satisfies TextStyle,
      localActionDetail: {
        color: colors.foregroundMuted,
        fontSize: 12,
        lineHeight: 17,
      } satisfies TextStyle,
      gestureBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        borderColor: colors.border,
        flexShrink: 0,
      } satisfies ViewStyle,
      gestureBadgeText: {
        color: colors.foregroundMuted,
        fontSize: 11.5,
        fontWeight: "600" as const,
      } satisfies TextStyle,
      menuChipRow: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        alignItems: "center" as const,
        gap: 6,
        marginTop: 4,
      } satisfies ViewStyle,
      menuChip: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 4,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 5,
        backgroundColor: colors.surface2,
        borderWidth: 1,
        borderColor: colors.border,
      } satisfies ViewStyle,
      menuChipText: {
        color: colors.foregroundMuted,
        fontSize: 11.5,
        fontWeight: "500" as const,
      } satisfies TextStyle,
    }),
    [colors, compact],
  );

  const localMenuItems = [
    { key: "copyFile", icon: "Copy" as const, label: t("copyFile") },
    { key: "copyAddress", icon: "Link2" as const, label: t("copyAddress") },
    { key: "openFile", icon: "FolderOpen" as const, label: t("openFile") },
  ] as const;

  return (
    <View style={styles.root} testID="link-pilot-settings">
      <View style={styles.overviewCard} testID="link-pilot-overview">
        <View style={styles.overviewHeader}>
          <View style={styles.identityRow}>
            <View style={styles.iconBadge}>
              <Icon name="Navigation" size={18} color={colors.accent} />
            </View>
            <View style={styles.identityCopy}>
              <View style={styles.titleRow}>
                <Text style={styles.pluginTitle}>Link Pilot</Text>
                <View style={styles.hostPill} testID="link-pilot-host">
                  <Icon name="Server" size={11} color={colors.foregroundMuted} />
                  <Text style={styles.hostPillText} numberOfLines={1}>
                    {host.label}
                  </Text>
                </View>
              </View>
              <Text style={styles.overviewSubtitle}>{t("overviewSubtitle")}</Text>
            </View>
          </View>

          <View
            style={[styles.statusPill, { borderColor: statusDescriptor.borderColor }]}
            testID="link-pilot-save-status"
          >
            <Icon name={statusDescriptor.icon} size={12} color={statusDescriptor.iconColor} />
            <Text style={[styles.statusPillText, { color: statusDescriptor.textColor }]}>
              {statusDescriptor.text}
            </Text>
          </View>
        </View>

        {settings.status === "ready" ? (
          <>
            <View style={styles.divider} />
            <View style={styles.overviewFooter}>
              <View style={styles.summaryRow}>
                <View style={styles.summaryChip}>
                  <Text style={styles.summaryChipKey}>{t("click")}</Text>
                  <Text style={styles.summaryChipKey}>→</Text>
                  <Text style={styles.summaryChipValue}>
                    {destinationLabel(settings.values.click)}
                  </Text>
                </View>
                <View style={styles.summaryChip}>
                  <Text style={styles.summaryChipKey}>{t("localModifiedGesture")}</Text>
                  <Text style={styles.summaryChipKey}>→</Text>
                  <Text style={styles.summaryChipValue}>
                    {destinationLabel(settings.values.modifiedClick)}
                  </Text>
                </View>
              </View>

              {showQuickActions ? (
                <View style={styles.quickActionsRow}>
                  {canSwap ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("swapActions")}
                      disabled={settings.saving}
                      onPress={() =>
                        saveValues({
                          click: settings.values.modifiedClick,
                          modifiedClick: settings.values.click,
                        })
                      }
                      testID="link-pilot-swap"
                      style={({ pressed }) => [
                        styles.actionButton,
                        pressed && !settings.saving ? styles.actionButtonPressed : null,
                        settings.saving ? styles.actionButtonDisabled : null,
                      ]}
                    >
                      <Icon name="ArrowLeftRight" size={13} color={colors.foregroundMuted} />
                      <Text style={styles.actionButtonText}>{t("swapActions")}</Text>
                    </Pressable>
                  ) : null}

                  {canReset ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("resetDefaults")}
                      disabled={settings.saving}
                      onPress={() => saveValues(DEFAULT_PREFERENCES)}
                      testID="link-pilot-reset"
                      style={({ pressed }) => [
                        styles.actionButton,
                        pressed && !settings.saving ? styles.actionButtonPressed : null,
                        settings.saving ? styles.actionButtonDisabled : null,
                      ]}
                    >
                      <Icon name="RotateCcw" size={13} color={colors.foregroundMuted} />
                      <Text style={styles.actionButtonText}>{t("resetDefaults")}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          </>
        ) : null}
      </View>

      <SettingsSection title={t("webLinksSection")} testID="link-pilot-web-section">
        {settings.status === "ready" ? (
          <SettingsCard testID="link-pilot-web-card">
            <View style={styles.ruleRow}>
              <View style={styles.ruleCopy}>
                <View style={styles.ruleTitleRow}>
                  <View style={styles.ruleIconWrap}>
                    <Icon name="MousePointerClick" size={13} color={colors.foregroundMuted} />
                  </View>
                  <Text style={styles.ruleTitle}>{t("click")}</Text>
                </View>
                <Text style={styles.ruleHint}>{destinationHint(settings.values.click)}</Text>
              </View>
              <DestinationSegmentedControl
                label={t("click")}
                value={settings.values.click}
                options={options}
                disabled={settings.saving}
                compact={compact}
                testID="link-pilot-click"
                colors={colors}
                onChange={(value) => change("click", value)}
              />
            </View>

            <View style={styles.ruleRow}>
              <View style={styles.ruleCopy}>
                <View style={styles.ruleTitleRow}>
                  <View style={styles.ruleIconWrap}>
                    <Icon name="Command" size={13} color={colors.foregroundMuted} />
                  </View>
                  <Text style={styles.ruleTitle}>{t("modifiedClick")}</Text>
                </View>
                <Text style={styles.ruleHint}>
                  {destinationHint(settings.values.modifiedClick)}
                </Text>
                <Text style={styles.ruleMetaHint}>{t("modifiedHint")}</Text>
              </View>
              <DestinationSegmentedControl
                label={t("modifiedClick")}
                value={settings.values.modifiedClick}
                options={options}
                disabled={settings.saving}
                compact={compact}
                testID="link-pilot-modified-click"
                colors={colors}
                onChange={(value) => change("modifiedClick", value)}
              />
            </View>
          </SettingsCard>
        ) : settings.status === "loading" ? (
          <SettingsCard testID="link-pilot-web-card">
            <View style={styles.stateRow} testID="link-pilot-loading">
              <View style={styles.stateLead}>
                <View style={styles.ruleIconWrap}>
                  <Icon name="RefreshCw" size={13} color={colors.foregroundMuted} />
                </View>
                <View style={styles.stateCopy}>
                  <Text style={styles.stateTitle}>{t("loading")}</Text>
                  <Text style={styles.stateDetail}>{t("loadingHint")}</Text>
                </View>
              </View>
            </View>
          </SettingsCard>
        ) : (
          <SettingsCard testID="link-pilot-web-card">
            <View style={styles.stateRow} testID="link-pilot-unavailable">
              <View style={styles.stateLead}>
                <View style={styles.ruleIconWrap}>
                  <Icon name="AlertCircle" size={14} color={colors.statusDanger} />
                </View>
                <View style={styles.stateCopy}>
                  <Text style={styles.stateTitle}>{t("unavailable")}</Text>
                  <Text style={styles.stateErrorText}>{settings.error}</Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("retry")}
                onPress={() => {
                  void settings.reload();
                }}
                testID="link-pilot-retry"
                style={({ pressed }) => [
                  styles.actionButton,
                  pressed ? styles.actionButtonPressed : null,
                ]}
              >
                <Icon name="RefreshCw" size={13} color={colors.foregroundMuted} />
                <Text style={styles.actionButtonText}>{t("retry")}</Text>
              </Pressable>
            </View>
          </SettingsCard>
        )}

        {settings.saveError ? (
          <View style={styles.saveErrorBanner} testID="link-pilot-save-error">
            <Icon name="AlertCircle" size={15} color={colors.statusDanger} />
            <View style={styles.stateCopy}>
              <Text style={styles.saveErrorTitle}>{t("unsaved")}</Text>
              <Text style={styles.stateErrorText}>{settings.saveError}</Text>
            </View>
          </View>
        ) : null}
      </SettingsSection>

      <SettingsSection title={t("localFilesSection")} testID="link-pilot-local-files-section">
        <SettingsCard>
          <View style={styles.localNote}>
            <Text style={styles.localNoteText}>{t("localFilesNote")}</Text>
          </View>

          <View style={styles.localRow} testID="link-pilot-local-click">
            <View style={styles.localLead}>
              <View style={styles.ruleIconWrap}>
                <Icon name="Eye" size={13} color={colors.foregroundMuted} />
              </View>
              <View style={styles.localCopy}>
                <Text style={styles.localActionTitle}>{t("localClickAction")}</Text>
                <Text style={styles.localActionDetail}>{t("localClickDetail")}</Text>
              </View>
            </View>
            <View style={styles.gestureBadge}>
              <Text style={styles.gestureBadgeText}>{t("localClickGesture")}</Text>
            </View>
          </View>

          <View style={styles.localRow} testID="link-pilot-local-modified">
            <View style={styles.localLead}>
              <View style={styles.ruleIconWrap}>
                <Icon name="FolderOpen" size={13} color={colors.foregroundMuted} />
              </View>
              <View style={styles.localCopy}>
                <Text style={styles.localActionTitle}>{t("localModifiedAction")}</Text>
                <Text style={styles.localActionDetail}>{t("localModifiedDetail")}</Text>
              </View>
            </View>
            <View style={styles.gestureBadge}>
              <Text style={styles.gestureBadgeText}>{t("localModifiedGesture")}</Text>
            </View>
          </View>

          <View style={styles.localRow} testID="link-pilot-local-context">
            <View style={styles.localLead}>
              <View style={styles.ruleIconWrap}>
                <Icon name="Menu" size={13} color={colors.foregroundMuted} />
              </View>
              <View style={styles.localCopy}>
                <Text style={styles.localActionTitle}>{t("localRightClickAction")}</Text>
                <View style={styles.menuChipRow}>
                  {localMenuItems.map((item) => (
                    <View key={item.key} style={styles.menuChip}>
                      <Icon name={item.icon} size={11} color={colors.foregroundMuted} />
                      <Text style={styles.menuChipText}>{item.label}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
            <View style={styles.gestureBadge}>
              <Text style={styles.gestureBadgeText}>{t("localRightClickGesture")}</Text>
            </View>
          </View>
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}
