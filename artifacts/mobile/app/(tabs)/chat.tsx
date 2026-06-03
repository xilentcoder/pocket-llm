import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import MessageBubble from "@/components/MessageBubble";
import { useLLM } from "@/contexts/LLMContext";
import { useColors } from "@/hooks/useColors";

export default function ChatScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { messages, isGenerating, loadedModelId, sendMessage, stopGeneration, clearChat } = useLLM();
  const [inputText, setInputText] = useState("");
  const inputRef = useRef<TextInput>(null);

  const modelName = loadedModelId ? (loadedModelId.split("/").pop() ?? loadedModelId) : null;

  const handleSend = useCallback(() => {
    const trimmed = inputText.trim();
    if (!trimmed || isGenerating || !loadedModelId) return;
    setInputText("");
    sendMessage(trimmed);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [inputText, isGenerating, loadedModelId, sendMessage]);

  const handleStop = useCallback(() => {
    stopGeneration();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, [stopGeneration]);

  const canSend = inputText.trim().length > 0 && !isGenerating && !!loadedModelId;

  const bottomPad = insets.bottom;
  const styles = makeStyles(colors);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: Platform.OS === "web" ? 67 : insets.top }]}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>Chat</Text>
          {modelName && (
            <View style={styles.modelPill}>
              <View style={[styles.activeDot, !isGenerating && { backgroundColor: colors.success }]} />
              <Text style={styles.modelPillText} numberOfLines={1}>{modelName}</Text>
            </View>
          )}
        </View>
        {messages.length > 0 && (
          <Pressable onPress={clearChat} hitSlop={12}>
            <Feather name="trash-2" size={18} color={colors.mutedForeground} />
          </Pressable>
        )}
      </View>

      {!loadedModelId ? (
        <View style={styles.emptyState}>
          <View style={[styles.emptyIcon, { backgroundColor: `${colors.primary}18`, borderColor: `${colors.primary}30` }]}>
            <Feather name="cpu" size={32} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>No model loaded</Text>
          <Text style={styles.emptySubtitle}>Load a model from your Library to start chatting</Text>
          <Pressable
            onPress={() => router.push("/(tabs)/library")}
            style={[styles.goLibraryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={[styles.goLibraryText, { color: colors.primaryForeground }]}>Go to Library</Text>
          </Pressable>
        </View>
      ) : messages.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={[styles.emptyIcon, { backgroundColor: `${colors.primary}18`, borderColor: `${colors.primary}30` }]}>
            <Feather name="message-square" size={32} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Say something</Text>
          <Text style={styles.emptySubtitle}>{modelName} is ready to chat</Text>
        </View>
      ) : (
        <FlatList
          data={[...messages].reverse()}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <MessageBubble message={item} />}
          inverted
          contentContainerStyle={{ paddingVertical: 12 }}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEnabled={!!messages.length}
        />
      )}

      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={0}
      >
        <View style={[styles.inputBar, { borderTopColor: colors.border, paddingBottom: bottomPad + 8 }]}>
          <TextInput
            ref={inputRef}
            value={inputText}
            onChangeText={setInputText}
            placeholder={loadedModelId ? "Message…" : "Load a model first…"}
            placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
            multiline
            maxLength={2000}
            editable={!!loadedModelId}
            returnKeyType="default"
          />
          <Pressable
            onPress={isGenerating ? handleStop : handleSend}
            disabled={!canSend && !isGenerating}
            style={[
              styles.sendBtn,
              {
                backgroundColor: isGenerating
                  ? colors.destructive
                  : canSend
                  ? colors.primary
                  : colors.secondary,
              },
            ]}
          >
            {isGenerating ? (
              <View style={styles.stopSquare} />
            ) : (
              <Feather name="arrow-up" size={18} color={canSend ? colors.primaryForeground : colors.mutedForeground} />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function makeStyles(colors: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    container: {
      flex: 1,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingBottom: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerLeft: {
      flex: 1,
      gap: 6,
    },
    headerTitle: {
      fontSize: 22,
      fontFamily: "Inter_700Bold",
      color: colors.foreground,
    },
    modelPill: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.secondary,
      borderRadius: 20,
      paddingHorizontal: 10,
      paddingVertical: 4,
      gap: 6,
      alignSelf: "flex-start",
    },
    activeDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.warning,
    },
    modelPillText: {
      fontSize: 12,
      color: colors.foreground,
      fontFamily: "Inter_500Medium",
      maxWidth: 200,
    },
    emptyState: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 40,
      gap: 12,
    },
    emptyIcon: {
      width: 72,
      height: 72,
      borderRadius: 36,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      marginBottom: 4,
    },
    emptyTitle: {
      fontSize: 20,
      fontFamily: "Inter_600SemiBold",
      color: colors.foreground,
      textAlign: "center",
    },
    emptySubtitle: {
      fontSize: 14,
      fontFamily: "Inter_400Regular",
      color: colors.mutedForeground,
      textAlign: "center",
      lineHeight: 20,
    },
    goLibraryBtn: {
      paddingHorizontal: 24,
      paddingVertical: 12,
      borderRadius: 24,
      marginTop: 8,
    },
    goLibraryText: {
      fontSize: 15,
      fontFamily: "Inter_600SemiBold",
    },
    inputBar: {
      flexDirection: "row",
      paddingHorizontal: 16,
      paddingTop: 10,
      borderTopWidth: 1,
      gap: 10,
      alignItems: "flex-end",
    },
    input: {
      flex: 1,
      borderRadius: 20,
      borderWidth: 1,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 12,
      fontSize: 15,
      fontFamily: "Inter_400Regular",
      maxHeight: 120,
    },
    sendBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
    },
    stopSquare: {
      width: 12,
      height: 12,
      borderRadius: 2,
      backgroundColor: "#fff",
    },
  });
}
