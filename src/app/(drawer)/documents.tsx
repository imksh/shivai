import React, { useCallback, useMemo, useState } from "react";
import { TouchableOpacity, View } from "react-native";
import { useColorScheme } from "nativewind";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import ImageViewer from "../../components/ui/data-display/ImageViewer";
import { Colors } from "../../constants/Colors";
import { type Document, useDocumentStore } from "../../store/useDocumentStore";
import { useLanguageStore } from "../../store/useLanguageStore";
import { translate } from "../../i18n";
import { documentService } from "../../services/document.service";
import { toast } from "../../utils/toast";

import { Txt } from "../../components/common/Typography";
import Card from "../../components/ui/data-display/Card";
import Button from "../../components/ui/buttons/Button";
import IconButton from "../../components/ui/buttons/IconButton";
import FloatingActionButton from "../../components/ui/buttons/FloatingActionButton";
import { HStack, VStack } from "../../components/ui/layout/Stack";
import ScrollContainer from "../../components/ui/layout/ScrollContainer";
import Badge from "../../components/ui/data-display/Badge";
import SearchBar from "../../components/ui/inputs/SearchBar";
import Drawer from "../../components/ui/Drawer";

function getDocumentIcon(
  type: string,
  name: string,
): keyof typeof Ionicons.glyphMap {
  const lowerType = type.toLowerCase();
  const lowerName = name.toLowerCase();
  if (
    lowerType.startsWith("image") ||
    /\.(png|jpg|jpeg|webp)$/.test(lowerName)
  ) {
    return "image-outline";
  }
  if (lowerType.includes("pdf") || lowerName.endsWith(".pdf")) {
    return "document-attach-outline";
  }
  if (/\.(ts|tsx|js|jsx|json|py|md|html|css)$/.test(lowerName)) {
    return "code-slash-outline";
  }
  return "document-text-outline";
}

function formatCharCount(length: number): string {
  if (length >= 1000) {
    return translate("documents.charsCountK", {
      count: (length / 1000).toFixed(1),
    });
  }
  return translate("documents.charsCount", { count: length });
}

export default function DocumentsScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];

  useLanguageStore((s) => s.language);
  const { documents, addDocument, removeDocument } = useDocumentStore();
  const [searchQuery, setSearchQuery] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<Document | null>(null);
  const [viewerImageUri, setViewerImageUri] = useState<string | null>(null);

  const handleOpenFile = useCallback((doc: Document) => {
    setPreviewDoc(null);
    const isImage =
      doc.type?.toLowerCase().startsWith("image") ||
      /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(doc.name);
    if (isImage) {
      setViewerImageUri(doc.path);
      return;
    }
    router.push({
      pathname: "/doc-viewer",
      params: {
        url: doc.path,
        name: doc.name,
        mimeType: doc.type,
      },
    });
  }, []);

  const totalChars = useMemo(
    () => documents.reduce((acc, doc) => acc + (doc.content?.length || 0), 0),
    [documents],
  );

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (doc) =>
        doc.name.toLowerCase().includes(q) ||
        doc.content.toLowerCase().includes(q),
    );
  }, [documents, searchQuery]);

  const handleImport = useCallback(async () => {
    try {
      setIsImporting(true);
      const file = await documentService.pickDocument();
      if (file) {
        const text = await documentService.extractText(file.uri, file.mimeType);
        addDocument({
          id: Date.now().toString(),
          name: file.name,
          type: file.mimeType || "text/plain",
          path: file.uri,
          createdAt: new Date().toISOString(),
          content: text,
        });
        toast.success(translate("documents.importedToast"), file.name);
      }
    } catch {
      toast.error(translate("documents.importFailed"));
    } finally {
      setIsImporting(false);
    }
  }, [addDocument]);

  const handleDeleteDoc = (doc: Document) => {
    removeDocument(doc.id);
    if (previewDoc?.id === doc.id) {
      setPreviewDoc(null);
    }
    toast.info(translate("documents.removedToast"), doc.name);
  };

  return (
    <View className="flex-1 bg-base-100">
      <ScrollContainer className="flex-1" showsVerticalScrollIndicator={false}>
        {/* Summary Strip & Search */}
        <View className="px-4 pt-2 pb-3">
          <HStack spacing={10}>
            <View className="flex-1 bg-base-200 border border-base-300 rounded-2xl p-3 flex-row items-center">
              <View
                className="w-9 h-9 rounded-xl items-center justify-center mr-2.5"
                style={{ backgroundColor: `${colors.primary}1A` }}
              >
                <Ionicons
                  name="folder-open-outline"
                  size={18}
                  color={colors.primary}
                />
              </View>
              <View>
                <Txt variant="lg" weight="bold">
                  {documents.length}
                </Txt>
                <Txt
                  variant="xs"
                  className="text-secondary"
                  t={
                    documents.length === 1
                      ? "documents.docsLabel"
                      : "documents.docsLabelPlural"
                  }
                >
                  {documents.length === 1 ? "Document" : "Documents"}
                </Txt>
              </View>
            </View>

            <View className="flex-1 bg-base-200 border border-base-300 rounded-2xl p-3 flex-row items-center">
              <View
                className="w-9 h-9 rounded-xl items-center justify-center mr-2.5"
                style={{ backgroundColor: `${colors.accent}1A` }}
              >
                <Ionicons
                  name="analytics-outline"
                  size={18}
                  color={colors.accent}
                />
              </View>
              <View>
                <Txt variant="lg" weight="bold">
                  {formatCharCount(totalChars)}
                </Txt>
                <Txt
                  variant="xs"
                  className="text-secondary"
                  t="documents.indexedText"
                >
                  Indexed Text
                </Txt>
              </View>
            </View>
          </HStack>

          {documents.length > 0 && (
            <View className="mt-3">
              <SearchBar
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={translate("documents.searchPlaceholder")}
                size="base"
                containerStyle={{ backgroundColor: colors.base200 }}
              />
            </View>
          )}
        </View>

        {/* Document List / Empty State */}
        <View className="px-4 pt-1 pb-24">
          {documents.length === 0 ? (
            <Card className="p-6 rounded-2xl border border-dashed border-base-300 bg-base-200 items-center mt-4">
              <View
                className="w-14 h-14 rounded-2xl items-center justify-center mb-3"
                style={{ backgroundColor: `${colors.primary}1A` }}
              >
                <Ionicons
                  name="document-text-outline"
                  size={28}
                  color={colors.primary}
                />
              </View>
              <Txt
                variant="lg"
                weight="bold"
                className="text-center"
                t="documents.emptyTitle"
              >
                No documents indexed yet
              </Txt>
              <Txt
                variant="sm"
                className="text-secondary text-center mt-1.5 mb-5 leading-5"
                t="documents.emptyDesc"
              >
                Import PDFs, text files, notes, or images to ground AI answers
                in your personal files completely offline.
              </Txt>
              <Button
                label={translate("documents.importFirst")}
                variant="primary"
                leftIcon="cloud-upload-outline"
                onPress={handleImport}
                isLoading={isImporting}
              />
            </Card>
          ) : filteredDocuments.length === 0 ? (
            <Card className="p-6 rounded-2xl border border-base-300 bg-base-200 items-center mt-4">
              <Ionicons
                name="search-outline"
                size={26}
                color={colors.secondary}
              />
              <Txt
                variant="md"
                weight="bold"
                className="mt-2"
                t="documents.noMatchTitle"
              >
                No matching documents
              </Txt>
              <Txt
                variant="sm"
                className="text-secondary text-center mt-1 mb-4"
                t="documents.noMatchDesc"
                params={{ query: searchQuery }}
              >
                No indexed documents match &quot;{searchQuery}&quot;.
              </Txt>
              <Button
                label={translate("documents.clearSearch")}
                variant="outline"
                size="sm"
                onPress={() => setSearchQuery("")}
              />
            </Card>
          ) : (
            <VStack spacing={12}>
              {filteredDocuments.map((doc) => {
                const typeLabel = (
                  doc.type.split("/")[1] || "text"
                ).toUpperCase();
                return (
                  <TouchableOpacity
                    key={doc.id}
                    activeOpacity={0.75}
                    onPress={() => setPreviewDoc(doc)}
                  >
                    <Card
                      elevation={1}
                      className="p-4 rounded-2xl border border-base-300 bg-base-200"
                    >
                      <HStack justify="space-between" align="center">
                        <HStack
                          align="center"
                          spacing={12}
                          className="flex-1 pr-2"
                        >
                          <View
                            className="w-11 h-11 rounded-xl items-center justify-center"
                            style={{ backgroundColor: `${colors.primary}1A` }}
                          >
                            <Ionicons
                              name={getDocumentIcon(doc.type, doc.name)}
                              size={22}
                              color={colors.primary}
                            />
                          </View>
                          <View className="flex-1">
                            <Txt variant="md" weight="bold" numberOfLines={1}>
                              {doc.name}
                            </Txt>
                            <HStack
                              spacing={6}
                              align="center"
                              className="mt-1 flex-wrap"
                            >
                              <Badge
                                label={typeLabel}
                                variant="secondary"
                                soft
                                size="sm"
                              />
                              <Badge
                                label={formatCharCount(
                                  doc.content?.length || 0,
                                )}
                                variant="info"
                                soft
                                size="sm"
                              />
                              <Txt variant="xs" className="text-secondary">
                                {new Date(doc.createdAt).toLocaleDateString()}
                              </Txt>
                            </HStack>
                          </View>
                        </HStack>

                        <HStack spacing={4} align="center">
                          <IconButton
                            icon="open-outline"
                            variant="ghost"
                            size="sm"
                            color={colors.primary}
                            onPress={() => handleOpenFile(doc)}
                          />
                          <IconButton
                            icon="trash-outline"
                            variant="ghost"
                            size="sm"
                            color={colors.error}
                            onPress={() => handleDeleteDoc(doc)}
                          />
                        </HStack>
                      </HStack>
                    </Card>
                  </TouchableOpacity>
                );
              })}
            </VStack>
          )}
        </View>
      </ScrollContainer>

      <Drawer
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        heightPercent={0.76}
        title={previewDoc?.name || translate("documents.previewTitle")}
        subtitle={
          previewDoc
            ? translate("documents.previewSubtitle", {
                size: formatCharCount(previewDoc.content?.length || 0),
                date: new Date(previewDoc.createdAt).toLocaleDateString(),
              })
            : undefined
        }
        titlePosition="left"
        paddingHorizontal="px-5"
        scrollContainer
        footer={
          previewDoc ? (
            <HStack spacing={10}>
              <IconButton
                icon="trash-outline"
                variant="outline"
                color={colors.error}
                onPress={() => handleDeleteDoc(previewDoc)}
              />
              <View className="flex-1">
                <Button
                  label={translate("viewer.openFile")}
                  variant="outline"
                  leftIcon="open-outline"
                  isFullWidth
                  onPress={() => handleOpenFile(previewDoc)}
                />
              </View>
              <View className="flex-1">
                <Button
                  label={translate("common.close")}
                  variant="primary"
                  isFullWidth
                  onPress={() => setPreviewDoc(null)}
                />
              </View>
            </HStack>
          ) : undefined
        }
      >
        <View className="bg-base-200 border border-base-300 rounded-2xl p-4 mb-4">
          <Txt variant="sm" className="text-base-content leading-6">
            {previewDoc?.content?.trim() ||
              translate("documents.noExtractableText")}
          </Txt>
        </View>
      </Drawer>

      <ImageViewer
        images={viewerImageUri ? [{ uri: viewerImageUri }] : []}
        imageIndex={0}
        visible={Boolean(viewerImageUri)}
        onRequestClose={() => setViewerImageUri(null)}
      />

      <FloatingActionButton
        icon="add-outline"
        isLoading={isImporting}
        onPress={handleImport}
      />
    </View>
  );
}
