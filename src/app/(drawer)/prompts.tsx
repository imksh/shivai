import React, { useMemo, useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { useColorScheme } from "nativewind";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { Colors } from "../../constants/Colors";
import { useChatStore } from "../../store/useChatStore";
import { usePromptStore } from "../../store/usePromptStore";
import { useLanguageStore } from "../../store/useLanguageStore";
import {
  getLocalizedPrompt,
  getLocalizedPromptCategory,
  translate,
} from "../../i18n";
import { toast } from "../../utils/toast";

import { Txt } from "../../components/common/Typography";
import Card from "../../components/ui/data-display/Card";
import IconButton from "../../components/ui/buttons/IconButton";
import Button from "../../components/ui/buttons/Button";
import FloatingActionButton from "../../components/ui/buttons/FloatingActionButton";
import { HStack, VStack } from "../../components/ui/layout/Stack";
import ScrollContainer from "../../components/ui/layout/ScrollContainer";
import Badge from "../../components/ui/data-display/Badge";
import Input from "../../components/ui/inputs/Input";
import TextArea from "../../components/ui/inputs/TextArea";
import SearchBar from "../../components/ui/inputs/SearchBar";
import Drawer from "../../components/ui/Drawer";

export default function PromptsScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];

  const router = useRouter();
  useLanguageStore((s) => s.language);
  const { addMessage } = useChatStore();
  const { prompts, addCustomPrompt, removePrompt } = usePromptStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newPromptText, setNewPromptText] = useState("");
  const [formError, setFormError] = useState("");

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(prompts.map((p) => p.category || "General")),
    );
    return ["All", ...unique];
  }, [prompts]);

  const filteredPrompts = prompts.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    const localized = getLocalizedPrompt(item);
    const matchesCategory =
      selectedCategory === "All" || item.category === selectedCategory;
    const matchesQuery =
      !q ||
      item.title.toLowerCase().includes(q) ||
      localized.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      localized.category.toLowerCase().includes(q) ||
      item.prompt.toLowerCase().includes(q) ||
      localized.prompt.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });

  const handleUsePrompt = (promptText: string) => {
    addMessage({
      id: Date.now().toString(),
      role: "user",
      content: promptText,
    });
    router.replace("/(drawer)");
  };

  const handleCopyPrompt = async (promptText: string) => {
    await Clipboard.setStringAsync(promptText);
    toast.success(translate("prompts.copiedToast"));
  };

  const handleSaveCustom = () => {
    if (!newTitle.trim() || !newPromptText.trim()) {
      setFormError(translate("prompts.formError"));
      return;
    }
    addCustomPrompt({
      title: newTitle.trim(),
      category: newCategory.trim() || "Custom",
      prompt: newPromptText.trim(),
    });
    setIsDrawerOpen(false);
    setNewTitle("");
    setNewCategory("");
    setNewPromptText("");
    setFormError("");
    toast.success(translate("prompts.savedToast"));
  };

  return (
    <View className="flex-1 bg-base-100">
      <ScrollContainer className="flex-1" showsVerticalScrollIndicator={false}>
        {/* Search & Category Filters */}
        <View className="px-4 pt-2 pb-3">
          <View className="mb-2">
            <SearchBar
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={translate("prompts.searchPlaceholder")}
              size="base"
              containerStyle={{ backgroundColor: colors.base200 }}
            />
          </View>

          {/* Category Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
          >
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 rounded-xl border ${
                    active
                      ? "bg-primary/15 border-primary"
                      : "bg-base-200 border-base-300"
                  }`}
                >
                  <Txt
                    variant="sm"
                    weight="semibold"
                    style={{
                      color: active ? colors.primary : colors.baseContent,
                    }}
                  >
                    {cat === "All"
                      ? translate("prompts.allCategory")
                      : getLocalizedPromptCategory(cat)}
                  </Txt>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Prompt Cards */}
        <View className="px-4 pt-1 pb-24">
          {filteredPrompts.length === 0 ? (
            <Card className="p-6 rounded-2xl border border-base-300 bg-base-200 items-center mt-4">
              <View className="w-12 h-12 rounded-2xl bg-base-100 items-center justify-center mb-3">
                <Ionicons
                  name="library-outline"
                  size={24}
                  color={colors.secondary}
                />
              </View>
              <Txt variant="md" weight="bold" t="prompts.emptyTitle">
                No matching prompts
              </Txt>
              <Txt
                variant="sm"
                className="text-secondary text-center mt-1 mb-4"
                t="prompts.emptyDesc"
              >
                Try clearing your search or create a custom prompt template.
              </Txt>
              {(searchQuery || selectedCategory !== "All") && (
                <Button
                  label={translate("prompts.resetFilters")}
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    setSearchQuery("");
                    setSelectedCategory("All");
                  }}
                />
              )}
            </Card>
          ) : (
            <VStack spacing={14}>
              {filteredPrompts.map((template) => {
                const localized = getLocalizedPrompt(template);
                return (
                  <Card
                    key={template.id}
                    elevation={1}
                    className="p-4 rounded-2xl border border-base-300 bg-base-200"
                  >
                    <HStack
                      justify="space-between"
                      align="flex-start"
                      className="mb-3"
                    >
                      <HStack
                        align="center"
                        className="flex-1 pr-2"
                        spacing={12}
                      >
                        <View
                          className="w-10 h-10 rounded-xl items-center justify-center"
                          style={{ backgroundColor: `${colors.primary}1A` }}
                        >
                          <Ionicons
                            name={
                              (template.icon as keyof typeof Ionicons.glyphMap) ||
                              "sparkles-outline"
                            }
                            size={20}
                            color={colors.primary}
                          />
                        </View>
                        <View className="flex-1">
                          <HStack
                            align="center"
                            spacing={6}
                            className="flex-wrap"
                          >
                            <Txt variant="md" weight="bold" numberOfLines={1}>
                              {localized.title}
                            </Txt>
                            {template.isCustom && (
                              <Badge
                                label={translate("chat.customBadge")}
                                variant="warning"
                                soft
                                size="sm"
                              />
                            )}
                          </HStack>
                          <Badge
                            label={localized.category}
                            variant="secondary"
                            soft
                            size="sm"
                            className="mt-1 self-start"
                          />
                        </View>
                      </HStack>

                      {template.isCustom && (
                        <IconButton
                          icon="trash-outline"
                          variant="ghost"
                          size="sm"
                          color={colors.error}
                          onPress={() => {
                            removePrompt(template.id);
                            toast.info(translate("prompts.removedToast"));
                          }}
                        />
                      )}
                    </HStack>

                    <View className="bg-base-100 p-3 rounded-xl border border-base-300 mb-3">
                      <Txt
                        variant="sm"
                        className="text-base-content/80 leading-5"
                        numberOfLines={4}
                      >
                        {localized.prompt.trim()}
                      </Txt>
                    </View>

                    <HStack justify="flex-end" spacing={8}>
                      <Button
                        label={translate("common.copy")}
                        variant="outline"
                        size="sm"
                        leftIcon="copy-outline"
                        onPress={() => handleCopyPrompt(localized.prompt)}
                      />
                      <Button
                        label={translate("prompts.usePrompt")}
                        variant="primary"
                        size="sm"
                        soft
                        rightIcon="arrow-forward-outline"
                        onPress={() => handleUsePrompt(localized.prompt)}
                      />
                    </HStack>
                  </Card>
                );
              })}
            </VStack>
          )}
        </View>
      </ScrollContainer>

      <Drawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        heightPercent={0.74}
        title={translate("prompts.addTitle")}
        subtitle={translate("prompts.addSubtitle")}
        titlePosition="left"
        paddingHorizontal="px-5"
        scrollContainer
        footer={
          <Button
            label={translate("prompts.savePrompt")}
            variant="primary"
            leftIcon="checkmark-circle-outline"
            isFullWidth
            onPress={handleSaveCustom}
          />
        }
      >
        <VStack spacing={4} className="pb-4">
          <Input
            label={translate("prompts.titleLabel")}
            placeholder={translate("prompts.titlePlaceholder")}
            value={newTitle}
            onChangeText={(text) => {
              setNewTitle(text);
              if (formError) setFormError("");
            }}
          />
          <Input
            label={translate("prompts.categoryLabel")}
            placeholder={translate("prompts.categoryPlaceholder")}
            value={newCategory}
            onChangeText={setNewCategory}
          />
          <TextArea
            label={translate("prompts.templateLabel")}
            placeholder={translate("prompts.templatePlaceholder")}
            value={newPromptText}
            onChangeText={(text) => {
              setNewPromptText(text);
              if (formError) setFormError("");
            }}
            error={formError || undefined}
          />
        </VStack>
      </Drawer>

      <FloatingActionButton
        icon="add-outline"
        onPress={() => {
          setFormError("");
          setIsDrawerOpen(true);
        }}
      />
    </View>
  );
}
