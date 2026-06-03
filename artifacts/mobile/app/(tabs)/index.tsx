import { Feather } from "@expo/vector-icons";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import ModelCard from "@/components/ModelCard";
import SearchBar from "@/components/SearchBar";
import { HFModelResult, useLLM } from "@/contexts/LLMContext";
import { useColors } from "@/hooks/useColors";

const FEATURED: HFModelResult[] = [
  {
    id: "HuggingFaceTB/SmolLM2-135M-Instruct",
    modelId: "HuggingFaceTB/SmolLM2-135M-Instruct",
    downloads: 180000,
    likes: 320,
    tags: ["tiny", "chat", "instruct"],
    pipeline_tag: "text-generation",
  },
  {
    id: "HuggingFaceTB/SmolLM2-360M-Instruct",
    modelId: "HuggingFaceTB/SmolLM2-360M-Instruct",
    downloads: 95000,
    likes: 180,
    tags: ["small", "chat", "instruct"],
    pipeline_tag: "text-generation",
  },
  {
    id: "Xenova/gpt2",
    modelId: "Xenova/gpt2",
    downloads: 2400000,
    likes: 890,
    tags: ["classic", "gpt2"],
    pipeline_tag: "text-generation",
  },
  {
    id: "Xenova/distilgpt2",
    modelId: "Xenova/distilgpt2",
    downloads: 1100000,
    likes: 440,
    tags: ["tiny", "distilled"],
    pipeline_tag: "text-generation",
  },
];

export default function ExploreScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { searchResults, isSearching, searchModels, clearSearch } = useLLM();
  const [query, setQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = useCallback(async () => {
    if (!query.trim()) return;
    setHasSearched(true);
    await searchModels(query.trim());
  }, [query, searchModels]);

  const handleClear = useCallback((text: string) => {
    setQuery(text);
    if (!text) {
      setHasSearched(false);
      clearSearch();
    }
  }, [clearSearch]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const styles = makeStyles(colors);

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.content, { paddingTop: topPad + 16 }]}
      showsVerticalScrollIndicator={false}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.pageTitle}>Explore</Text>
          <Text style={styles.pageSubtitle}>Find & download HuggingFace models</Text>
          <View style={styles.searchRow}>
            <SearchBar
              value={query}
              onChangeText={handleClear}
              onSubmit={handleSearch}
              placeholder="Search transformers.js models…"
              isLoading={isSearching}
            />
          </View>

          {!hasSearched && (
            <>
              <View style={styles.sectionHeader}>
                <Feather name="star" size={14} color={colors.warning} />
                <Text style={styles.sectionTitle}>Recommended for Mobile</Text>
              </View>
              <Text style={styles.sectionSubtitle}>
                Quantized ONNX models that run on-device via transformers.js
              </Text>
            </>
          )}

          {hasSearched && !isSearching && (
            <Text style={styles.resultCount}>
              {searchResults.length} result{searchResults.length !== 1 ? "s" : ""}
            </Text>
          )}
        </View>
      }
      data={hasSearched ? searchResults : FEATURED}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <View style={styles.cardWrap}>
          <ModelCard model={item} isCurated={!hasSearched} />
        </View>
      )}
      ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
      ListEmptyComponent={
        hasSearched && !isSearching ? (
          <View style={styles.emptyState}>
            <Feather name="search" size={32} color={colors.mutedForeground} />
            <Text style={styles.emptyText}>No models found</Text>
            <Text style={styles.emptySubtext}>Try a different search term</Text>
          </View>
        ) : isSearching ? (
          <View style={styles.emptyState}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : null
      }
      ListFooterComponent={
        <View style={{ height: insets.bottom + 20 }}>
          {!hasSearched && (
            <View style={[styles.hintCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name="info" size={14} color={colors.primary} />
              <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
                First load requires internet. After caching, models run fully offline.
              </Text>
            </View>
          )}
        </View>
      }
    />
  );
}

function makeStyles(colors: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    content: {
      paddingHorizontal: 20,
    },
    header: {
      marginBottom: 16,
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
      marginBottom: 16,
    },
    searchRow: {
      marginBottom: 20,
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginBottom: 4,
    },
    sectionTitle: {
      fontSize: 16,
      fontFamily: "Inter_600SemiBold",
      color: colors.foreground,
    },
    sectionSubtitle: {
      fontSize: 13,
      fontFamily: "Inter_400Regular",
      color: colors.mutedForeground,
      marginBottom: 14,
      lineHeight: 18,
    },
    resultCount: {
      fontSize: 13,
      fontFamily: "Inter_500Medium",
      color: colors.mutedForeground,
      marginBottom: 12,
    },
    cardWrap: {
      marginBottom: 0,
    },
    emptyState: {
      alignItems: "center",
      paddingVertical: 48,
      gap: 10,
    },
    emptyText: {
      fontSize: 16,
      fontFamily: "Inter_600SemiBold",
      color: colors.foreground,
    },
    emptySubtext: {
      fontSize: 13,
      fontFamily: "Inter_400Regular",
      color: colors.mutedForeground,
    },
    hintCard: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      padding: 14,
      borderRadius: colors.radius,
      borderWidth: 1,
      marginTop: 20,
    },
    hintText: {
      flex: 1,
      fontSize: 12,
      fontFamily: "Inter_400Regular",
      lineHeight: 17,
    },
  });
}
