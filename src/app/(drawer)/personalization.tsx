import React, { useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { useColorScheme } from "nativewind";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "../../constants/Colors";
import { Txt } from "../../components/common/Typography";
import Card from "@/components/ui/data-display/Card";
import Switch from "@/components/ui/inputs/Switch";
import Badge from "@/components/ui/data-display/Badge";
import Button from "@/components/ui/buttons/Button";
import IconButton from "@/components/ui/buttons/IconButton";
import Input from "@/components/ui/inputs/Input";
import TextArea from "@/components/ui/inputs/TextArea";
import ScrollContainer from "@/components/ui/layout/ScrollContainer";
import { HStack } from "@/components/ui/layout/Stack";
import { usePersonalizationStore } from "../../store/usePersonalizationStore";
import { useLanguageStore } from "../../store/useLanguageStore";
import { getLocalizedPersonality, translate } from "../../i18n";
import { toast } from "../../utils/toast";

export default function PersonalizationScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  useLanguageStore((s) => s.language);

  const {
    enabled,
    systemInstructions,
    memories,
    profiles,
    activeProfileId,
    toggleEnabled,
    setSystemInstructions,
    setActiveProfile,
    addMemory,
    removeMemory,
  } = usePersonalizationStore();

  const [instructionsText, setInstructionsText] = useState(systemInstructions);
  const [newMemoryText, setNewMemoryText] = useState("");

  const hasUnsavedInstructions =
    instructionsText.trim() !== systemInstructions.trim();

  const handleSaveInstructions = () => {
    setSystemInstructions(instructionsText.trim());
    toast.success(translate("personalization.instructionsSaved"));
  };

  const handleSelectProfile = (id: string, prompt: string, title: string) => {
    setActiveProfile(id);
    setInstructionsText(prompt);
    toast.success(translate("personalization.presetApplied", { title }));
  };

  const handleAddMemory = () => {
    const trimmed = newMemoryText.trim();
    if (!trimmed) return;
    addMemory(trimmed);
    setNewMemoryText("");
    toast.success(translate("personalization.memoryAdded"));
  };

  return (
    <View className="flex-1 bg-base-100">
      <ScrollContainer
        className="flex-1 px-4 pt-2"
        showsVerticalScrollIndicator={false}
      >
        {/* Enable / Disable Personalization Toggle */}
        <Card className="p-4 rounded-2xl mb-6 border border-base-300 bg-base-200">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center flex-1 mr-3">
              <View
                className="w-11 h-11 rounded-2xl items-center justify-center mr-3"
                style={{ backgroundColor: `${colors.primary}1A` }}
              >
                <Ionicons name="sparkles" size={22} color={colors.primary} />
              </View>
              <View className="flex-1">
                <HStack align="center" spacing={8}>
                  <Txt variant="md" weight="bold" t="personalization.title">
                    AI Personalization
                  </Txt>
                  <Badge
                    label={
                      enabled
                        ? translate("common.active")
                        : translate("common.paused")
                    }
                    variant={enabled ? "success" : "neutral"}
                    soft
                    size="sm"
                  />
                </HStack>
                <Txt
                  variant="xs"
                  className="text-secondary mt-0.5"
                  t="personalization.subtitle"
                >
                  Apply personality rules & remembered facts to every chat
                </Txt>
              </View>
            </View>
            <Switch checked={enabled} onChange={toggleEnabled} />
          </View>
        </Card>

        {/* Personality Presets */}
        <View className="mb-6">
          <View className="flex-row items-center justify-between mb-2 px-1">
            <Txt
              variant="xs"
              weight="semibold"
              className="text-secondary uppercase"
              t="personalization.presetsSection"
            >
              Personality Presets
            </Txt>
            <Txt
              variant="xs"
              className="text-secondary"
              t="personalization.tapToApply"
            >
              Tap to apply
            </Txt>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
          >
            {profiles.map((profile) => {
              const isSelected = activeProfileId === profile.id;
              const localized = getLocalizedPersonality(profile);
              return (
                <TouchableOpacity
                  key={profile.id}
                  onPress={() =>
                    handleSelectProfile(
                      profile.id,
                      localized.prompt,
                      localized.title,
                    )
                  }
                  className={`flex-row items-center px-3.5 py-2.5 rounded-2xl border ${
                    isSelected
                      ? "bg-primary/15 border-primary"
                      : "bg-base-200 border-base-300"
                  }`}
                >
                  <Ionicons
                    name={
                      (profile.icon as keyof typeof Ionicons.glyphMap) ||
                      "sparkles-outline"
                    }
                    size={16}
                    color={isSelected ? colors.primary : colors.baseContent}
                    style={{ marginRight: 6 }}
                  />
                  <Txt
                    variant="sm"
                    weight="semibold"
                    style={{
                      color: isSelected ? colors.primary : colors.baseContent,
                    }}
                  >
                    {localized.title}
                  </Txt>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Section 1: Custom Instructions */}
        <View className="mb-6">
          <View className="flex-row items-center justify-between mb-2 px-1">
            <Txt
              variant="xs"
              weight="semibold"
              className="text-secondary uppercase"
              t="personalization.instructionsSection"
            >
              Custom AI Instructions
            </Txt>
            {hasUnsavedInstructions && (
              <Badge
                label={translate("personalization.unsaved")}
                variant="warning"
                soft
                size="sm"
              />
            )}
          </View>

          <Card className="p-4 rounded-2xl border border-base-300 bg-base-200">
            <Txt
              variant="sm"
              className="text-secondary mb-3"
              t="personalization.instructionsHint"
            >
              Describe your preferred tone, response length, or coding language.
            </Txt>
            <TextArea
              placeholder={translate("personalization.instructionsPlaceholder")}
              value={instructionsText}
              onChangeText={setInstructionsText}
              containerStyle={{ backgroundColor: colors.base100, height: 120 }}
            />
            <HStack justify="space-between" align="center">
              <Txt
                variant="xs"
                className="text-secondary"
                t="personalization.charCount"
                params={{ count: instructionsText.trim().length }}
              >
                {instructionsText.trim().length} characters
              </Txt>
              <Button
                label={translate("personalization.saveInstructions")}
                variant="primary"
                size="sm"
                leftIcon="checkmark-outline"
                disabled={!hasUnsavedInstructions}
                onPress={handleSaveInstructions}
              />
            </HStack>
          </Card>
        </View>

        {/* Section 2: AI Memory / Facts */}
        <View className="mb-10 pb-28">
          <View className="flex-row items-center justify-between mb-2 px-1">
            <Txt
              variant="xs"
              weight="semibold"
              className="text-secondary uppercase"
              t="personalization.memoriesSection"
              params={{ count: memories.length }}
            >
              Remembered Facts ({memories.length})
            </Txt>
            <Badge
              label={translate("personalization.localOnly")}
              variant="info"
              soft
              size="sm"
            />
          </View>

          <Card className="p-4 rounded-2xl border border-base-300 bg-base-200">
            {/* Add Memory Input */}
            <View className="flex-row items-center gap-2.5 mb-4">
              <View className="flex-1">
                <Input
                  placeholder={translate("personalization.addFactPlaceholder")}
                  value={newMemoryText}
                  onChangeText={setNewMemoryText}
                  onSubmitEditing={handleAddMemory}
                  returnKeyType="done"
                  leftIcon="bulb-outline"
                  className=""
                />
              </View>
              <IconButton
                icon="add"
                variant="primary"
                onPress={handleAddMemory}
                size="sm"
              />
            </View>

            {/* List of Memories */}
            {memories.length === 0 ? (
              <View className="p-5 items-center justify-center border border-dashed border-base-300 rounded-2xl bg-base-100/50">
                <Ionicons
                  name="journal-outline"
                  size={28}
                  color={colors.secondary}
                />
                <Txt
                  variant="sm"
                  weight="semibold"
                  className="mt-2"
                  t="personalization.emptyMemoriesTitle"
                >
                  No saved memories yet
                </Txt>
                <Txt
                  variant="xs"
                  className="text-secondary mt-1 text-center"
                  t="personalization.emptyMemoriesDesc"
                >
                  Add facts above so your assistant keeps context across chats.
                </Txt>
              </View>
            ) : (
              <View className="gap-2">
                {memories.map((item) => (
                  <View
                    key={item.id}
                    className="flex-row items-center justify-between bg-base-100 p-3 rounded-xl border border-base-300"
                  >
                    <View className="flex-row items-center flex-1 mr-2">
                      <View
                        className="w-8 h-8 rounded-lg items-center justify-center mr-2.5"
                        style={{ backgroundColor: `${colors.primary}15` }}
                      >
                        <Ionicons
                          name="bookmark-outline"
                          size={16}
                          color={colors.primary}
                        />
                      </View>
                      <Txt
                        variant="sm"
                        weight="medium"
                        className="flex-1 leading-5"
                      >
                        {item.text}
                      </Txt>
                    </View>
                    <IconButton
                      icon="trash-outline"
                      variant="ghost"
                      size="sm"
                      color={colors.error}
                      onPress={() => {
                        removeMemory(item.id);
                        toast.success(
                          translate("personalization.memoryRemoved"),
                        );
                      }}
                    />
                  </View>
                ))}
              </View>
            )}
          </Card>
        </View>
      </ScrollContainer>
    </View>
  );
}
