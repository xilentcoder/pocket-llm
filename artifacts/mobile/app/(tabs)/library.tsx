import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SavedModel, useLLM } from "@/contexts/LLMContext";
import { useColors } from "@/hooks/useColors";
import { extractQuant, formatSize } from "@/utils/llamaFormat";

function ModelRow({
  model,
  isLoaded,
  isLoading,
  onLoad,
  onDelete,
}: {
  model: SavedModel;
  isLoaded: boolean;
  isLoading: boolean;
  onLoad: () => void;
  onDelete: () => void;
}) {
  const colors = useColors();
  const quant = extractQuant(model.filename);
  const modelName = model.filename.replace(".gguf", "");
  const orgName = model.modelId.split("/")[0];

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: colors.card,
          borderColor: isLoaded ? `${colors.success}50` : colors.border,
          borderWidth: isLoaded ? 1.5 : 1,
        },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: isLoaded ? `${colors.success}18` : `${colors.primary}18` }]}>
        <Feather
          name={isLoaded ? "check-circle" : "cpu"}
          size={22}
          color={isLoaded ? colors.success : colors.primary}
        />
      </View>

      <View style={styles.rowInfo}>
        <Text style={[styles.rowName, { color: colors.foreground }]} numberOfLines={1}>
          {modelName}
        </Text>
        <Text style={[styles.rowOrg, { color: colors.mutedForeground }]} numberOfLines={1}>
          {orgName}
        </Text>
        <View style={styles.rowMeta}>
          {quant ? (
            <View style={[styles.quantBadge, { backgroundColor: `${colors.primary}18` }]}>
              <Text style={[styles.quantText, { color: colors.primary }]}>{quant}</Text>
            </View>
          ) : null}
          <Text style={[styles.sizeText, { color: colors.mutedForeground }]}>
            {formatSize(model.sizeBytes)}
          </Text>
        </View>
      </View>

      <View style={styles.rowActions}>
        {isLoaded ? (
          <View style={[styles.activeBadge, { backgroundColor: `${colors.success}18` }]}>
            <View style={[styles.activeDot, { backgroundColor: colors.success }]} />
            <Text style={[styles.activeText, { color: colors.success }]}>Active</Text>
          </View>
        ) : (
          <Pressable
            onPress={onLoad}
            disabled={isLoading}
            style={({ pressed }) => [
              styles.loadBtn,
              { backgroundColor: colors.primary, opacity: pressed || isLoading ? 0.6 : 1 },
            ]}
          >
            <Text style={styles.loadBtnText}>{isLoading ? "Loading…" : "Load"}</Text>
          </Pressable>
        )}
        <Pressable
          onPress={onDelete}
          hitSlop={12}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, padding: 4 })}
        >
          <Feather name="trash-2" size={16} color={colors.mutedForeground} />
        </Pressable>
      </View>
    </View>
  );
}

export default function LibraryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { savedModels, loadedModelId, isLoadingModel, loadModel, deleteModel, unloadModel } =
    useLLM();

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const handleLoad = useCallback(
    (model: SavedModel) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      loadModel(model);
    },
    [loadModel]
  );

  const handleDelete = useCallback(
    (model: SavedModel) => {
      Alert.alert(
        "Delete model",
        `Delete "${model.filename.replace(".gguf", "")}"? This will remove the file from your device.`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: () => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              deleteModel(model.id);
            },
          },
        ]
      );
    },
    [deleteModel]
  );

  const handleUnload = useCallback(() => {
    Alert.alert("Unload model", "Free up memory by unloading the active model?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Unload",
        onPress: () => {
          unloadModel();
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        },
      },
    ]);
  }, [unloadModel]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[styles.content, { paddingTop: topPad + 16 }]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.pageTitle, { color: colors.foreground }]}>Library</Text>
      <Text style={[styles.pageSubtitle, { color: colors.mutedForeground }]}>
        Your downloaded GGUF models
      </Text>

      {loadedModelId && (
        <Pressable
          onPress={handleUnload}
          style={[styles.unloadBar, { backgroundColor: `${colors.success}12`, borderColor: `${colors.success}30` }]}
        >
          <View style={[styles.activeDot, { backgroundColor: colors.success }]} />
          <Text style={[styles.unloadText, { color: colors.success }]}>
            Model active — tap to unload & free memory
          </Text>
          <Feather name="x-circle" size={16} color={colors.success} />
        </Pressable>
      )}

      {savedModels.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={[styles.emptyIcon, { backgroundColor: `${colors.primary}15`, borderColor: `${colors.primary}30` }]}>
            <Feather name="inbox" size={32} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No models yet</Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
            Go to Explore, search for a GGUF model and download a file
          </Text>
        </View>
      ) : (
        <View style={styles.modelList}>
          {savedModels.map((model) => (
            <ModelRow
              key={model.id}
              model={model}
              isLoaded={loadedModelId === model.id}
              isLoading={isLoadingModel}
              onLoad={() => handleLoad(model)}
              onDelete={() => handleDelete(model)}
            />
          ))}
        </View>
      )}

      <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Feather name="wifi-off" size={18} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.infoTitle, { color: colors.foreground }]}>Fully offline</Text>
          <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
            Once downloaded, models run entirely on your device. No internet needed for chat.
          </Text>
        </View>
      </View>

      <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Feather name="alert-triangle" size={18} color={colors.warning} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.infoTitle, { color: colors.foreground }]}>Requires native build</Text>
          <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
            This app uses llama.cpp and must be built as an APK. It will not run in Expo Go.
            Run <Text style={{ fontFamily: "Inter_600SemiBold" }}>eas build --platform android --profile preview</Text> to generate your APK.
          </Text>
        </View>
      </View>

      <View style={{ height: insets.bottom + 24 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20 },
  pageTitle: { fontSize: 28, fontFamily: "Inter_700Bold" },
  pageSubtitle: { fontSize: 14, fontFamily: "Inter_400Regular", marginTop: 4, marginBottom: 20 },
  unloadBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 20,
  },
  unloadText: { flex: 1, fontSize: 13, fontFamily: "Inter_500Medium" },
  activeDot: { width: 8, height: 8, borderRadius: 4 },
  emptyState: { alignItems: "center", paddingVertical: 48, gap: 12 },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  emptyTitle: { fontSize: 20, fontFamily: "Inter_600SemiBold" },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
    paddingHorizontal: 20,
  },
  modelList: { gap: 10, marginBottom: 24 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 14,
    gap: 12,
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  rowInfo: { flex: 1, gap: 2, minWidth: 0 },
  rowName: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  rowOrg: { fontSize: 12, fontFamily: "Inter_400Regular" },
  rowMeta: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  quantBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  quantText: { fontSize: 11, fontFamily: "Inter_700Bold" },
  sizeText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  rowActions: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 0 },
  activeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  activeText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  loadBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  loadBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#fff" },
  infoCard: {
    flexDirection: "row",
    gap: 14,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "flex-start",
    marginBottom: 12,
  },
  infoTitle: { fontSize: 13, fontFamily: "Inter_600SemiBold", marginBottom: 3 },
  infoText: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 17 },
});
