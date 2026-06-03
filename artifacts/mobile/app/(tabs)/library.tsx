import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback, useState } from "react";
import {
  Alert,
  FlatList,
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

const CURATED: SavedModel[] = [
  {
    id: "HuggingFaceTB/SmolLM2-135M-Instruct",
    name: "SmolLM2 135M Instruct",
    sizeLabel: "~270 MB",
    savedAt: 0,
    isChatModel: true,
  },
  {
    id: "HuggingFaceTB/SmolLM2-360M-Instruct",
    name: "SmolLM2 360M Instruct",
    sizeLabel: "~720 MB",
    savedAt: 0,
    isChatModel: true,
  },
  {
    id: "Xenova/distilgpt2",
    name: "DistilGPT-2",
    sizeLabel: "~170 MB",
    savedAt: 0,
    isChatModel: false,
  },
  {
    id: "Xenova/gpt2",
    name: "GPT-2",
    sizeLabel: "~250 MB",
    savedAt: 0,
    isChatModel: false,
  },
];

function ModelRow({ model, onLoad, onDelete, isLoaded, isLoading, loadProgress, loadProgressFile }: {
  model: SavedModel;
  onLoad: (id: string) => void;
  onDelete?: (id: string) => void;
  isLoaded: boolean;
  isLoading: boolean;
  loadProgress: number;
  loadProgressFile: string;
}) {
  const colors = useColors();
  const styles = makeRowStyles(colors);

  return (
    <View style={styles.row}>
      <View style={styles.rowLeft}>
        <View style={[styles.iconWrap, { backgroundColor: isLoaded ? `${colors.success}18` : `${colors.primary}18` }]}>
          <Feather
            name={isLoaded ? "check-circle" : "cpu"}
            size={20}
            color={isLoaded ? colors.success : colors.primary}
          />
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>{model.name || model.id.split("/").pop()}</Text>
          <Text style={styles.org} numberOfLines={1}>{model.id.split("/")[0]}</Text>
          {isLoading && (
            <View style={styles.progressWrap}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${loadProgress}%` as `${number}%` }]} />
              </View>
              <Text style={styles.progressText} numberOfLines={1}>
                {loadProgressFile || `${loadProgress}%`}
              </Text>
            </View>
          )}
        </View>
      </View>

      <View style={styles.actions}>
        {model.sizeLabel ? (
          <Text style={styles.sizeLabel}>{model.sizeLabel}</Text>
        ) : null}
        {isLoaded ? (
          <View style={[styles.activeBadge, { backgroundColor: `${colors.success}20` }]}>
            <Text style={[styles.activeText, { color: colors.success }]}>Active</Text>
          </View>
        ) : (
          <Pressable
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onLoad(model.id); }}
            disabled={isLoading}
            style={({ pressed }) => [styles.loadBtn, { backgroundColor: colors.primary, opacity: pressed || isLoading ? 0.6 : 1 }]}
          >
            <Text style={styles.loadBtnText}>{isLoading ? "Loading…" : "Load"}</Text>
          </Pressable>
        )}
        {onDelete && (
          <Pressable
            onPress={() => onDelete(model.id)}
            hitSlop={12}
            style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
          >
            <Feather name="trash-2" size={16} color={colors.mutedForeground} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export default function LibraryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { savedModels, loadedModelId, isLoadingModel, loadProgress, loadProgressFile, loadModel, removeModel } = useLLM();
  const [activeLoadingId, setActiveLoadingId] = useState<string | null>(null);

  const handleLoad = useCallback((id: string) => {
    setActiveLoadingId(id);
    loadModel(id);
  }, [loadModel]);

  const handleDelete = useCallback((id: string) => {
    Alert.alert(
      "Remove model",
      "Remove this model from your library? The cached data on device may still remain.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            removeModel(id);
          },
        },
      ]
    );
  }, [removeModel]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const styles = makeStyles(colors);

  const savedIds = new Set(savedModels.map((m) => m.id));
  const curatedNotSaved = CURATED.filter((m) => !savedIds.has(m.id));

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topPad + 16 }]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.pageTitle}>Library</Text>
      <Text style={styles.pageSubtitle}>Manage your local AI models</Text>

      {savedModels.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your Models</Text>
          {savedModels.map((model) => (
            <ModelRow
              key={model.id}
              model={model}
              onLoad={handleLoad}
              onDelete={handleDelete}
              isLoaded={loadedModelId === model.id}
              isLoading={isLoadingModel && activeLoadingId === model.id}
              loadProgress={loadProgress}
              loadProgressFile={loadProgressFile}
            />
          ))}
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Recommended for Mobile</Text>
        <Text style={styles.sectionSubtitle}>
          Small models optimized for on-device inference
        </Text>
        {curatedNotSaved.map((model) => (
          <ModelRow
            key={model.id}
            model={model}
            onLoad={handleLoad}
            isLoaded={loadedModelId === model.id}
            isLoading={isLoadingModel && activeLoadingId === model.id}
            loadProgress={loadProgress}
            loadProgressFile={loadProgressFile}
          />
        ))}
        {CURATED.filter((m) => savedIds.has(m.id)).map((model) => {
          const saved = savedModels.find((m) => m.id === model.id)!;
          return (
            <ModelRow
              key={model.id}
              model={saved}
              onLoad={handleLoad}
              onDelete={handleDelete}
              isLoaded={loadedModelId === model.id}
              isLoading={isLoadingModel && activeLoadingId === model.id}
              loadProgress={loadProgress}
              loadProgressFile={loadProgressFile}
            />
          );
        })}
      </View>

      <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Feather name="wifi-off" size={18} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={styles.infoTitle}>Offline after first load</Text>
          <Text style={styles.infoText}>
            Models are cached on your device after the first download. Chat works fully offline once loaded.
          </Text>
        </View>
      </View>

      <View style={{ height: insets.bottom + 20 }} />
    </ScrollView>
  );
}

function makeRowStyles(colors: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.card,
      borderRadius: colors.radius,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 8,
      gap: 10,
    },
    rowLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      flex: 1,
      minWidth: 0,
    },
    iconWrap: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    info: {
      flex: 1,
      gap: 2,
      minWidth: 0,
    },
    name: {
      fontSize: 14,
      fontFamily: "Inter_600SemiBold",
      color: colors.foreground,
    },
    org: {
      fontSize: 12,
      fontFamily: "Inter_400Regular",
      color: colors.mutedForeground,
    },
    progressWrap: {
      gap: 3,
      marginTop: 4,
    },
    progressTrack: {
      height: 3,
      backgroundColor: colors.border,
      borderRadius: 2,
      overflow: "hidden",
    },
    progressFill: {
      height: "100%",
      backgroundColor: colors.primary,
    },
    progressText: {
      fontSize: 10,
      color: colors.mutedForeground,
      fontFamily: "Inter_400Regular",
    },
    actions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flexShrink: 0,
    },
    sizeLabel: {
      fontSize: 11,
      color: colors.mutedForeground,
      fontFamily: "Inter_400Regular",
    },
    loadBtn: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 20,
    },
    loadBtnText: {
      fontSize: 13,
      fontFamily: "Inter_600SemiBold",
      color: "#fff",
    },
    activeBadge: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
    },
    activeText: {
      fontSize: 12,
      fontFamily: "Inter_600SemiBold",
    },
  });
}

function makeStyles(colors: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    container: {
      flex: 1,
    },
    content: {
      paddingHorizontal: 20,
    },
    pageTitle: {
      fontSize: 28,
      fontFamily: "Inter_700Bold",
      color: colors.foreground,
    },
    pageSubtitle: {
      fontSize: 14,
      fontFamily: "Inter_400Regular",
      color: colors.mutedForeground,
      marginTop: 4,
      marginBottom: 24,
    },
    section: {
      marginBottom: 28,
    },
    sectionTitle: {
      fontSize: 16,
      fontFamily: "Inter_600SemiBold",
      color: colors.foreground,
      marginBottom: 6,
    },
    sectionSubtitle: {
      fontSize: 13,
      fontFamily: "Inter_400Regular",
      color: colors.mutedForeground,
      marginBottom: 12,
      lineHeight: 18,
    },
    infoCard: {
      flexDirection: "row",
      gap: 14,
      padding: 16,
      borderRadius: colors.radius,
      borderWidth: 1,
      alignItems: "flex-start",
      marginBottom: 12,
    },
    infoTitle: {
      fontSize: 13,
      fontFamily: "Inter_600SemiBold",
      color: colors.foreground,
      marginBottom: 3,
    },
    infoText: {
      fontSize: 12,
      fontFamily: "Inter_400Regular",
      color: colors.mutedForeground,
      lineHeight: 17,
    },
  });
}
