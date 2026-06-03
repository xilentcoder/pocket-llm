import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { GGUFFile, HFGGUFModel, useLLM } from "@/contexts/LLMContext";
import { useColors } from "@/hooks/useColors";
import {
  extractQuant,
  formatSize,
  quantLabel,
} from "@/utils/llamaFormat";

interface Props {
  model: HFGGUFModel;
  onClose: () => void;
}

function FileRow({ file, onDownload }: { file: GGUFFile; onDownload: () => void }) {
  const colors = useColors();
  const { downloadingId, downloadProgress, savedModels } = useLLM();
  const fileId = `${file.modelId}/${file.filename}`;
  const isDownloading = downloadingId === fileId;
  const isSaved = savedModels.some((m) => m.id === fileId);
  const quant = extractQuant(file.filename);
  const label = quantLabel(quant);

  return (
    <View style={[styles.fileRow, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <View style={styles.fileInfo}>
        <View style={styles.fileTop}>
          {quant ? (
            <View style={[styles.quantBadge, { backgroundColor: `${colors.primary}20` }]}>
              <Text style={[styles.quantText, { color: colors.primary }]}>{quant}</Text>
            </View>
          ) : null}
          {label ? (
            <Text style={[styles.quantLabel, { color: colors.mutedForeground }]}>{label}</Text>
          ) : null}
        </View>
        <Text style={[styles.filename, { color: colors.foreground }]} numberOfLines={1}>
          {file.filename}
        </Text>
        {file.sizeBytes ? (
          <Text style={[styles.fileSize, { color: colors.mutedForeground }]}>
            {formatSize(file.sizeBytes)}
          </Text>
        ) : null}
      </View>

      {isDownloading ? (
        <View style={styles.downloadingState}>
          <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
            <View
              style={[styles.progressFill, { width: `${downloadProgress}%` as `${number}%`, backgroundColor: colors.primary }]}
            />
          </View>
          <Text style={[styles.progressText, { color: colors.mutedForeground }]}>
            {downloadProgress}%
          </Text>
        </View>
      ) : isSaved ? (
        <View style={[styles.savedBadge, { backgroundColor: `${colors.success}20` }]}>
          <Feather name="check" size={14} color={colors.success} />
          <Text style={[styles.savedText, { color: colors.success }]}>Saved</Text>
        </View>
      ) : (
        <Pressable
          onPress={onDownload}
          style={({ pressed }) => [
            styles.downloadBtn,
            { backgroundColor: colors.primary, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Feather name="download" size={14} color="#fff" />
          <Text style={styles.downloadBtnText}>Download</Text>
        </Pressable>
      )}
    </View>
  );
}

export default function GGUFFileSheet({ model, onClose }: Props) {
  const colors = useColors();
  const { modelFiles, isFetchingFiles, downloadFile, downloadingId } = useLLM();

  const handleDownload = (file: GGUFFile) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    downloadFile(file);
  };

  return (
    <Modal animationType="slide" transparent presentationStyle="overFullScreen" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: colors.card }]}>
        <View style={[styles.handle, { backgroundColor: colors.border }]} />

        <View style={styles.sheetHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sheetTitle, { color: colors.foreground }]} numberOfLines={1}>
              {model.id.split("/").pop()}
            </Text>
            <Text style={[styles.sheetOrg, { color: colors.mutedForeground }]}>
              {model.id.split("/")[0]}
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={16}>
            <Feather name="x" size={22} color={colors.mutedForeground} />
          </Pressable>
        </View>

        <View style={[styles.tip, { backgroundColor: `${colors.warning}15`, borderColor: `${colors.warning}30` }]}>
          <Feather name="info" size={13} color={colors.warning} />
          <Text style={[styles.tipText, { color: colors.mutedForeground }]}>
            Q4_K_M is the best balance of quality and size for most phones.
          </Text>
        </View>

        {isFetchingFiles ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>
              Loading files…
            </Text>
          </View>
        ) : modelFiles.length === 0 ? (
          <View style={styles.loading}>
            <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>
              No GGUF files found
            </Text>
          </View>
        ) : (
          <ScrollView
            style={styles.fileList}
            contentContainerStyle={{ gap: 8, paddingBottom: 40 }}
            showsVerticalScrollIndicator={false}
          >
            {modelFiles.map((file) => (
              <FileRow
                key={file.filename}
                file={file}
                onDownload={() => handleDownload(file)}
              />
            ))}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingTop: 12,
    maxHeight: "80%",
    minHeight: 300,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 16,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 14,
    gap: 12,
  },
  sheetTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  sheetOrg: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  tip: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  tipText: {
    flex: 1,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 17,
  },
  loading: {
    padding: 32,
    alignItems: "center",
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  fileList: {
    flex: 1,
  },
  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  fileInfo: {
    flex: 1,
    gap: 3,
  },
  fileTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  quantBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  quantText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.3,
  },
  quantLabel: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  filename: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  fileSize: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  downloadingState: {
    width: 90,
    gap: 4,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
  },
  progressText: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  savedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  savedText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  downloadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },
  downloadBtnText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
});
