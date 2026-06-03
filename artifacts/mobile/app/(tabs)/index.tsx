import { Feather } from "@expo/vector-icons";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import GGUFFileSheet from "@/components/GGUFFileSheet";
import SearchBar from "@/components/SearchBar";
import { HFGGUFModel, useLLM } from "@/contexts/LLMContext";
import { useColors } from "@/hooks/useColors";

function formatDownloads(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

const FEATURED: HFGGUFModel[] = [
  { id: "TheBloke/Llama-2-7B-Chat-GGUF", downloads: 2800000, likes: 1200, tags: ["llama", "chat", "gguf"] },
  { id: "TheBloke/Mistral-7B-Instruct-v0.1-GGUF", downloads: 1900000, likes: 900, tags: ["mistral", "instruct", "gguf"] },
  { id: "TheBloke/phi-2-GGUF", downloads: 850000, likes: 600, tags: ["phi", "small", "gguf"] },
  { id: "TheBloke/TinyLlama-1.1B-Chat-v1.0-GGUF", downloads: 720000, likes: 450, tags: ["tiny", "chat", "gguf"] },
  { id: "TheBloke/Llama-2-13B-chat-GGUF", downloads: 1400000, likes: 780, tags: ["llama", "chat", "large", "gguf"] },
];

function ModelCard({ model, onSelect }: { model: HFGGUFModel; onSelect: () => void }) {
  const colors = useColors();
  const { savedModels } = useLLM();
  const name = model.id.split("/").pop() ?? model.id;
  const org = model.id.split("/")[0];
  const savedCount = savedModels.filter((m) => m.modelId === model.id).length;

  return (
    <Pressable
      onPress={onSelect}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={styles.cardLeft}>
        <Text style={[styles.cardOrg, { color: colors.mutedForeground }]}>{org}</Text>
        <Text style={[styles.cardName, { color: colors.foreground }]} numberOfLines={2}>
          {name}
        </Text>
        <View style={styles.cardMeta}>
          <View style={styles.metaItem}>
            <Feather name="download" size={11} color={colors.mutedForeground} />
            <Text style={[styles.metaText, { color: colors.mutedForeground }]}>
              {formatDownloads(model.downloads)}
            </Text>
          </View>
          {savedCount > 0 && (
            <View style={[styles.savedPill, { backgroundColor: `${colors.success}20` }]}>
              <Feather name="check" size={10} color={colors.success} />
              <Text style={[styles.savedPillText, { color: colors.success }]}>
                {savedCount} saved
              </Text>
            </View>
          )}
        </View>
      </View>
      <View style={[styles.selectBtn, { backgroundColor: `${colors.primary}18`, borderColor: `${colors.primary}40` }]}>
        <Text style={[styles.selectBtnText, { color: colors.primary }]}>Files</Text>
        <Feather name="chevron-right" size={14} color={colors.primary} />
      </View>
    </Pressable>
  );
}

export default function ExploreScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { searchResults, isSearching, searchModels, clearSearch, selectModel, selectedModel } = useLLM();
  const [query, setQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = useCallback(async () => {
    if (!query.trim()) return;
    setHasSearched(true);
    await searchModels(query.trim());
  }, [query, searchModels]);

  const handleChangeText = useCallback((text: string) => {
    setQuery(text);
    if (!text) {
      setHasSearched(false);
      clearSearch();
    }
  }, [clearSearch]);

  const handleSelectModel = useCallback((model: HFGGUFModel) => {
    selectModel(model);
  }, [selectModel]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const data = hasSearched ? searchResults : FEATURED;

  return (
    <>
      <FlatList
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.content, { paddingTop: topPad + 16 }]}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={[styles.pageTitle, { color: colors.foreground }]}>Explore</Text>
            <Text style={[styles.pageSubtitle, { color: colors.mutedForeground }]}>
              Search & download GGUF models
            </Text>
            <SearchBar
              value={query}
              onChangeText={handleChangeText}
              onSubmit={handleSearch}
              placeholder="Search GGUF models on HuggingFace…"
              isLoading={isSearching}
            />
            <View style={[styles.formatBadge, { backgroundColor: `${colors.primary}15`, borderColor: `${colors.primary}30` }]}>
              <Feather name="cpu" size={13} color={colors.primary} />
              <Text style={[styles.formatText, { color: colors.primary }]}>
                GGUF format · runs via llama.cpp · fully offline after download
              </Text>
            </View>

            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {hasSearched
                ? isSearching
                  ? "Searching…"
                  : `${searchResults.length} results`
                : "Popular Models"}
            </Text>
          </View>
        }
        data={data}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ModelCard model={item} onSelect={() => handleSelectModel(item)} />
        )}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        ListEmptyComponent={
          hasSearched && !isSearching ? (
            <View style={styles.emptyState}>
              <Feather name="search" size={32} color={colors.mutedForeground} />
              <Text style={[styles.emptyText, { color: colors.foreground }]}>No results</Text>
              <Text style={[styles.emptySubtext, { color: colors.mutedForeground }]}>
                Try a different search term
              </Text>
            </View>
          ) : isSearching ? (
            <View style={styles.emptyState}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : null
        }
        ListFooterComponent={<View style={{ height: insets.bottom + 24 }} />}
      />

      {selectedModel && (
        <GGUFFileSheet model={selectedModel} onClose={() => selectModel(null)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20 },
  header: { marginBottom: 16, gap: 0 },
  pageTitle: { fontSize: 28, fontFamily: "Inter_700Bold" },
  pageSubtitle: { fontSize: 14, fontFamily: "Inter_400Regular", marginTop: 4, marginBottom: 16 },
  formatBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 20,
  },
  formatText: { fontSize: 12, fontFamily: "Inter_500Medium", flex: 1 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", marginBottom: 12 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  cardLeft: { flex: 1, gap: 4 },
  cardOrg: { fontSize: 11, fontFamily: "Inter_400Regular" },
  cardName: { fontSize: 15, fontFamily: "Inter_600SemiBold", lineHeight: 20 },
  cardMeta: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  savedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  savedPillText: { fontSize: 11, fontFamily: "Inter_500Medium" },
  selectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    flexShrink: 0,
  },
  selectBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  emptyState: { alignItems: "center", paddingVertical: 48, gap: 10 },
  emptyText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  emptySubtext: { fontSize: 13, fontFamily: "Inter_400Regular" },
});
