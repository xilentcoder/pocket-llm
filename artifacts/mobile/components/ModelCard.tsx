import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { HFModelResult, SavedModel, useLLM } from "@/contexts/LLMContext";
import { useColors } from "@/hooks/useColors";

interface ModelCardProps {
  model: HFModelResult | SavedModel;
  isCurated?: boolean;
  compact?: boolean;
}

function isSavedModel(m: HFModelResult | SavedModel): m is SavedModel {
  return "savedAt" in m;
}

function formatDownloads(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function modelName(id: string): string {
  return id.split("/").pop() ?? id;
}

function modelOrg(id: string): string {
  return id.includes("/") ? id.split("/")[0] : "";
}

export default function ModelCard({ model, isCurated = false, compact = false }: ModelCardProps) {
  const colors = useColors();
  const { loadedModelId, isLoadingModel, loadProgress, loadProgressFile, loadModel, savedModels } = useLLM();

  const modelId = isSavedModel(model) ? model.id : (model.modelId ?? model.id);
  const isSaved = savedModels.some((m) => m.id === modelId);
  const isLoaded = loadedModelId === modelId;
  const isThisLoading = isLoadingModel && loadProgress > 0;

  const scaleAnim = React.useRef(new Animated.Value(1)).current;

  const handlePress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Animated.sequence([
      Animated.timing(scaleAnim, { toValue: 0.97, duration: 80, useNativeDriver: true }),
      Animated.timing(scaleAnim, { toValue: 1, duration: 80, useNativeDriver: true }),
    ]).start();
    loadModel(modelId);
  }, [loadModel, modelId, scaleAnim]);

  const name = modelName(modelId);
  const org = modelOrg(modelId);
  const isHFResult = !isSavedModel(model);
  const downloads = isHFResult ? (model as HFModelResult).downloads : undefined;
  const sizeLabel = isSavedModel(model) ? model.sizeLabel : undefined;

  const styles = makeStyles(colors);

  return (
    <Animated.View style={[styles.card, { transform: [{ scale: scaleAnim }] }, compact && styles.compactCard]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          {isCurated && (
            <View style={styles.starBadge}>
              <Feather name="star" size={10} color={colors.warning} />
            </View>
          )}
          <View style={styles.titleBlock}>
            {org ? <Text style={styles.org}>{org}</Text> : null}
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
          </View>
        </View>

        {isLoaded ? (
          <View style={styles.loadedBadge}>
            <View style={styles.loadedDot} />
            <Text style={styles.loadedText}>Active</Text>
          </View>
        ) : (
          <Pressable
            onPress={handlePress}
            disabled={isLoadingModel}
            style={({ pressed }) => [
              styles.actionBtn,
              pressed && { opacity: 0.7 },
            ]}
          >
            {isLoadingModel && !isLoaded ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <>
                <Feather
                  name={isSaved ? "play" : "download"}
                  size={14}
                  color={colors.primaryForeground}
                />
                <Text style={styles.actionText}>{isSaved ? "Load" : "Download"}</Text>
              </>
            )}
          </Pressable>
        )}
      </View>

      {isLoadingModel && !isLoaded && (
        <View style={styles.progressContainer}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${loadProgress}%` as `${number}%` }]} />
          </View>
          <Text style={styles.progressText} numberOfLines={1}>
            {loadProgressFile || `${loadProgress}%`}
          </Text>
        </View>
      )}

      <View style={styles.meta}>
        {downloads != null && (
          <View style={styles.metaItem}>
            <Feather name="download" size={11} color={colors.mutedForeground} />
            <Text style={styles.metaText}>{formatDownloads(downloads)}</Text>
          </View>
        )}
        {sizeLabel && (
          <View style={styles.metaItem}>
            <Feather name="hard-drive" size={11} color={colors.mutedForeground} />
            <Text style={styles.metaText}>{sizeLabel}</Text>
          </View>
        )}
        {isSaved && (
          <View style={[styles.metaItem, styles.savedBadge]}>
            <Feather name="check" size={10} color={colors.success} />
            <Text style={[styles.metaText, { color: colors.success }]}>Cached</Text>
          </View>
        )}
      </View>
    </Animated.View>
  );
}

function makeStyles(colors: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: colors.radius,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    compactCard: {
      padding: 12,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
      gap: 8,
    },
    starBadge: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: `${colors.warning}22`,
      alignItems: "center",
      justifyContent: "center",
    },
    titleBlock: {
      flex: 1,
    },
    org: {
      fontSize: 11,
      color: colors.mutedForeground,
      fontFamily: "Inter_400Regular",
    },
    name: {
      fontSize: 15,
      fontFamily: "Inter_600SemiBold",
      color: colors.foreground,
    },
    loadedBadge: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: `${colors.success}22`,
      borderRadius: 20,
      paddingHorizontal: 10,
      paddingVertical: 5,
      gap: 5,
    },
    loadedDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.success,
    },
    loadedText: {
      fontSize: 12,
      color: colors.success,
      fontFamily: "Inter_500Medium",
    },
    actionBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.primary,
      borderRadius: 20,
      paddingHorizontal: 12,
      paddingVertical: 7,
      gap: 5,
      minWidth: 80,
      justifyContent: "center",
    },
    actionText: {
      fontSize: 13,
      color: colors.primaryForeground,
      fontFamily: "Inter_600SemiBold",
    },
    progressContainer: {
      gap: 4,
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
      borderRadius: 2,
    },
    progressText: {
      fontSize: 11,
      color: colors.mutedForeground,
      fontFamily: "Inter_400Regular",
    },
    meta: {
      flexDirection: "row",
      gap: 12,
      flexWrap: "wrap",
    },
    metaItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    metaText: {
      fontSize: 12,
      color: colors.mutedForeground,
      fontFamily: "Inter_400Regular",
    },
    savedBadge: {
      backgroundColor: `${colors.success}18`,
      borderRadius: 10,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
  });
}
