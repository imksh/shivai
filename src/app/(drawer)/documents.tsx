import React from "react";
import { View } from "react-native";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { useDocumentStore } from "../../store/useDocumentStore";
import { documentService } from "../../services/document.service";
import { toast } from "../../utils/toast";

import { Txt } from "../../components/common/Typography";
import Card from "../../components/ui/data-display/Card";
import Button from "../../components/ui/buttons/Button";
import IconButton from "../../components/ui/buttons/IconButton";
import { HStack, VStack } from "../../components/ui/layout/Stack";
import ScrollContainer from "../../components/ui/layout/ScrollContainer";
import Badge from "../../components/ui/data-display/Badge";

export default function DocumentsScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  
  const { documents, addDocument, removeDocument } = useDocumentStore();

  const handleImport = async () => {
    try {
      const file = await documentService.pickDocument();
      if (file) {
        toast.success("Document imported", file.name);
        
        // Mock extract text
        const text = await documentService.extractText(file.uri, file.mimeType);
        
        addDocument({
          id: Date.now().toString(),
          name: file.name,
          type: file.mimeType || "text/plain",
          path: file.uri,
          createdAt: new Date().toISOString(),
          content: text
        });
      }
    } catch {
      toast.error("Failed to import document");
    }
  };

  return (
    <ScrollContainer style={{ flex: 1, backgroundColor: colors.base100 }}>
      <View className="px-4 pt-6 pb-2">
        <HStack justify="space-between" align="center" className="mb-2">
          <Txt variant="2xl" className="font-extrabold">Knowledge Base</Txt>
          <Button label="Import" variant="primary" icon="add" onPress={handleImport} />
        </HStack>
        <Txt variant="base" className="text-base-content/70 mb-4">
          Upload documents to ask questions about them completely offline.
        </Txt>
      </View>

      <View className="px-4 mt-4">
        {documents.length === 0 ? (
          <View style={{ alignItems: 'center', marginTop: 60 }}>
            <Txt variant="lg" className="font-bold text-base-content/60">No documents yet.</Txt>
          </View>
        ) : (
          <VStack spacing={12}>
            {documents.map((doc) => (
              <Card key={doc.id} elevation={1} className="p-4 rounded-2xl">
                <HStack justify="space-between" align="center">
                  <VStack spacing={4} style={{ flex: 1 }}>
                    <Txt variant="lg" className="font-bold">{doc.name}</Txt>
                    <HStack spacing={8} align="center">
                      <Badge label={doc.type.split('/')[1] || "text"} variant="secondary" soft />
                      <Txt variant="xs" className="text-base-content/50">
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </Txt>
                    </HStack>
                  </VStack>
                  <IconButton 
                    icon="trash-outline" 
                    variant="error" 
                    onPress={() => removeDocument(doc.id)} 
                  />
                </HStack>
              </Card>
            ))}
          </VStack>
        )}
      </View>
    </ScrollContainer>
  );
}
