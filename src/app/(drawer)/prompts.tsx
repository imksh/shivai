import React, { useState } from "react";
import { View, Modal } from "react-native";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { useRouter } from "expo-router";
import { useChatStore } from "../../store/useChatStore";
import { usePromptStore } from "../../store/usePromptStore";

import { Txt } from "../../components/common/Typography";
import Card from "../../components/ui/data-display/Card";
import IconButton from "../../components/ui/buttons/IconButton";
import Button from "../../components/ui/buttons/Button";
import { HStack, VStack } from "../../components/ui/layout/Stack";
import ScrollContainer from "../../components/ui/layout/ScrollContainer";
import Badge from "../../components/ui/data-display/Badge";
import Input from "../../components/ui/inputs/Input";
import TextArea from "../../components/ui/inputs/TextArea";

export default function PromptsScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  
  const router = useRouter();
  const { addMessage } = useChatStore();
  const { prompts, addCustomPrompt, removePrompt } = usePromptStore();

  const [isModalVisible, setIsModalVisible] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newPromptText, setNewPromptText] = useState("");

  const handleUsePrompt = (promptText: string) => {
    addMessage({
      id: Date.now().toString(),
      role: 'user',
      content: promptText
    });
    router.replace("/(drawer)");
  };

  const handleSaveCustom = () => {
    if (!newTitle.trim() || !newPromptText.trim()) return;
    addCustomPrompt({
      title: newTitle.trim(),
      category: newCategory.trim() || "Custom",
      prompt: newPromptText.trim(),
    });
    setIsModalVisible(false);
    setNewTitle("");
    setNewCategory("");
    setNewPromptText("");
  };

  return (
    <ScrollContainer style={{ flex: 1, backgroundColor: colors.base100 }}>
      <View className="px-4 pt-6 pb-2">
        <HStack justify="space-between" align="center" className="mb-2">
          <Txt variant="2xl" className="font-extrabold">Prompt Library</Txt>
          <Button label="New" variant="primary" icon="add" onPress={() => setIsModalVisible(true)} />
        </HStack>
        <Txt variant="base" className="text-base-content/70 mb-4">
          Quickly start tasks using predefined, optimized prompt templates or create your own.
        </Txt>
      </View>

      <View className="px-4 mt-2 pb-10">
        <VStack spacing={16}>
          {prompts.map((template) => (
            <Card key={template.id} elevation={1} className="p-4 rounded-2xl relative overflow-hidden">
              <VStack spacing={8}>
                <HStack justify="space-between" align="flex-start">
                  <VStack style={{ flex: 1, marginRight: 16 }}>
                    <HStack align="center" spacing={8}>
                      <Txt variant="lg" className="font-bold">{template.title}</Txt>
                      {template.isCustom && <Badge label="CUSTOM" variant="warning" soft size="sm" />}
                    </HStack>
                    <Badge label={template.category} variant="secondary" soft className="mt-1 self-start" />
                  </VStack>
                  <HStack spacing={8} align="center">
                    {template.isCustom && (
                      <IconButton 
                        icon="trash-outline" 
                        variant="error" 
                        onPress={() => removePrompt(template.id)}
                      />
                    )}
                    <IconButton 
                      icon="arrow-forward-outline" 
                      variant="primary" 
                      soft 
                      onPress={() => handleUsePrompt(template.prompt)}
                    />
                  </HStack>
                </HStack>
                <View className="bg-base-200 p-3 rounded-lg mt-2 border border-base-300">
                  <Txt variant="sm" className="text-base-content/70 font-mono">
                    {template.prompt}
                  </Txt>
                </View>
              </VStack>
            </Card>
          ))}
        </VStack>
      </View>

      <Modal visible={isModalVisible} animationType="slide" transparent>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <View style={{ backgroundColor: colors.base100, padding: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
            <HStack justify="space-between" align="center" className="mb-6">
              <Txt variant="xl" className="font-bold">Add Custom Prompt</Txt>
              <IconButton icon="close" variant="secondary" onPress={() => setIsModalVisible(false)} />
            </HStack>

            <VStack spacing={16} className="mb-6">
              <Input 
                label="Title" 
                placeholder="e.g. Generate README" 
                value={newTitle} 
                onChangeText={setNewTitle} 
              />
              <Input 
                label="Category" 
                placeholder="e.g. Development" 
                value={newCategory} 
                onChangeText={setNewCategory} 
              />
              <TextArea 
                label="Prompt Template" 
                placeholder="Write your prompt here..." 
                value={newPromptText} 
                onChangeText={setNewPromptText} 
              />
            </VStack>

            <Button label="Save Prompt" variant="primary" isFullWidth onPress={handleSaveCustom} />
          </View>
        </View>
      </Modal>
    </ScrollContainer>
  );
}
