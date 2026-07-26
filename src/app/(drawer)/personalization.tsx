import React, { useState } from "react";
import { View, ScrollView, TouchableOpacity, TextInput } from "react-native";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { Txt } from "../../components/common/Typography";
import Card from "@/components/ui/data-display/Card";
import Switch from "@/components/ui/inputs/Switch";
import Badge from "@/components/ui/data-display/Badge";
import Button from "@/components/ui/buttons/Button";
import IconButton from "@/components/ui/buttons/IconButton";
import { usePersonalizationStore } from "../../store/usePersonalizationStore";
import { toast } from "../../utils/toast";

export default function PersonalizationScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];

  const {
    enabled,
    systemInstructions,
    memories,
    toggleEnabled,
    setSystemInstructions,
    addMemory,
    removeMemory,
  } = usePersonalizationStore();

  const [instructionsText, setInstructionsText] = useState(systemInstructions);
  const [newMemoryText, setNewMemoryText] = useState("");

  const handleSaveInstructions = () => {
    setSystemInstructions(instructionsText);
    toast.success("Custom instructions saved!");
  };

  const handleAddMemory = () => {
    if (!newMemoryText.trim()) return;
    addMemory(newMemoryText.trim());
    setNewMemoryText("");
    toast.success("Memory added!");
  };

  return (
    <View className="flex-1 bg-base-100">
      <ScrollView className="flex-1 px-4 pt-4" showsVerticalScrollIndicator={false}>
        {/* Enable / Disable Personalization Toggle */}
        <Card className="p-4 rounded-2xl mb-5 border border-base-300 bg-base-200">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center flex-1 mr-3">
              <View className="w-10 h-10 rounded-xl bg-primary/10 items-center justify-center mr-3">
                <Ionicons name="sparkles" size={22} color={colors.primary} />
              </View>
              <View className="flex-1">
                <Txt variant="md" weight="bold">
                  AI Personalization
                </Txt>
                <Txt variant="sm" className="text-secondary">
                  Inject memory & rules into AI prompts
                </Txt>
              </View>
            </View>
            <Switch checked={enabled} onChange={toggleEnabled} />
          </View>
        </Card>

        {/* Section 1: Custom Instructions */}
        <View className="mb-6">
          <View className="flex-row items-center justify-between mb-2 px-1">
            <Txt variant="sm" weight="semibold" className="text-secondary uppercase">
              Custom AI Instructions
            </Txt>
          </View>

          <Card className="p-4 rounded-2xl border border-base-300 bg-base-200">
            <Txt variant="sm" className="text-secondary mb-3">
              What would you like ShivAi to know about you to provide better responses?
            </Txt>
            <TextInput
              placeholder="e.g. I am a software developer. Always provide concise explanations with code snippets in TypeScript..."
              placeholderTextColor={colors.secondary}
              value={instructionsText}
              onChangeText={setInstructionsText}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              className="bg-base-100 text-base-content p-3.5 rounded-xl border border-base-300 min-h-[100px] text-base mb-3"
            />
            <Button
              label="Save Instructions"
              variant="primary"
              onPress={handleSaveInstructions}
            />
          </Card>
        </View>

        {/* Section 2: AI Memory / Facts */}
        <View className="mb-8">
          <View className="flex-row items-center justify-between mb-2 px-1">
            <Txt variant="sm" weight="semibold" className="text-secondary uppercase">
              Remembered Facts ({memories.length})
            </Txt>
            <Badge label="100% Local Storage" variant="info" soft size="sm" />
          </View>

          <Card className="p-4 rounded-2xl border border-base-300 bg-base-200">
            {/* Add Memory Input */}
            <View className="flex-row items-center space-x-2 mb-4">
              <TextInput
                placeholder="Add a fact (e.g. I work with React Native)..."
                placeholderTextColor={colors.secondary}
                value={newMemoryText}
                onChangeText={setNewMemoryText}
                className="flex-1 bg-base-100 text-base-content px-3.5 py-2.5 rounded-xl border border-base-300 text-base mr-2"
              />
              <IconButton
                icon="add"
                variant="primary"
                onPress={handleAddMemory}
              />
            </View>

            {/* List of Memories */}
            {memories.length === 0 ? (
              <View className="p-4 items-center justify-center border border-dashed border-base-300 rounded-xl">
                <Ionicons name="journal-outline" size={28} color={colors.secondary} />
                <Txt variant="sm" className="text-secondary mt-2 text-center">
                  No saved memories yet. Add facts above for ShivAi to remember.
                </Txt>
              </View>
            ) : (
              <View className="space-y-2">
                {memories.map((item) => (
                  <View
                    key={item.id}
                    className="flex-row items-center justify-between bg-base-100 p-3 rounded-xl border border-base-300 my-1"
                  >
                    <View className="flex-row items-center flex-1 mr-2">
                      <Ionicons
                        name="bookmark-outline"
                        size={18}
                        color={colors.primary}
                        className="mr-2.5"
                      />
                      <Txt variant="base" weight="medium" className="flex-1">
                        {item.text}
                      </Txt>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        removeMemory(item.id);
                        toast.success("Fact removed");
                      }}
                      className="p-1"
                    >
                      <Ionicons name="trash-outline" size={18} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </View>
      </ScrollView>
    </View>
  );
}
