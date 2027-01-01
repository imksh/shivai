import React, { useEffect, useState } from "react";
import { View, FlatList, TouchableOpacity, TextInput, Modal } from "react-native";
import { useColorScheme } from "nativewind";
import { Colors } from "../../../constants/Colors";
import { Txt } from "../../../components/common/Typography";
import { Ionicons } from "@expo/vector-icons";
import { useCodeStore } from "../../../store/useCodeStore";
import { useRouter } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import JSZip from "jszip";
import ConfirmationToast from "../../../components/common/ConfirmationToast";
import { toast } from "../../../utils/toast";

export default function FilesScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const router = useRouter();

  const {
    files,
    activeFileId,
    isInitialized,
    initializeWorkspace,
    setActiveFile,
    createFile,
    renameFile,
    deleteFile,
    updateFileContent,
  } = useCodeStore();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [renameTargetId, setRenameTargetId] = useState<string | null>(null);
  
  const [confirmToastState, setConfirmToastState] = useState<{name: string, message: string, fun: () => void} | null>(null);

  useEffect(() => {
    if (!isInitialized) {
      initializeWorkspace();
    }
  }, [isInitialized, initializeWorkspace]);

  const handleCreateFile = async () => {
    if (newFileName.trim()) {
      await createFile(newFileName.trim());
      setNewFileName("");
      setIsCreateModalOpen(false);
    }
  };

  const handleRenameFile = async () => {
    if (renameTargetId && newFileName.trim()) {
      await renameFile(renameTargetId, newFileName.trim());
      setRenameTargetId(null);
      setNewFileName("");
      setIsRenameModalOpen(false);
    }
  };

  const confirmDelete = (id: string, name: string) => {
    setConfirmToastState({
      name: "Delete File",
      message: `Are you sure you want to delete ${name}?`,
      fun: () => deleteFile(id)
    });
  };

  const handleImportFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets || result.assets.length === 0) return;
      
      const file = result.assets[0];
      const content = await FileSystem.readAsStringAsync(file.uri);
      // Wait for it to be created, its id is its name
      await createFile(file.name);
      await updateFileContent(file.name, content);
      toast.success("File imported successfully");
    } catch {
      toast.error("Failed to import file");
    }
  };

  const handleExportAndClear = async () => {
    if (files.length === 0) {
      toast.error("Workspace is empty");
      return;
    }
    
    setConfirmToastState({
      name: "Export & Clear",
      message: "This will bundle all your files into a ZIP, share it, and then permanently delete them from the workspace. Continue?",
      fun: async () => {
        try {
          const zip = new JSZip();
          for (const file of files) {
            if (!file.name.startsWith('.git')) {
              zip.file(file.name, file.content || "");
            }
          }
          const zipContent = await zip.generateAsync({ type: 'base64' });
          const uri = FileSystem.cacheDirectory + 'workspace.zip';
          await FileSystem.writeAsStringAsync(uri, zipContent, { encoding: FileSystem.EncodingType.Base64 });
          
          if (await Sharing.isAvailableAsync()) {
            await Sharing.shareAsync(uri);
            // Clear workspace
            for (const file of files) {
              await deleteFile(file.id);
            }
            toast.success("Workspace exported and cleared!");
          } else {
            toast.error("Sharing is not available on this device");
          }
        } catch {
          toast.error("Failed to export workspace");
        }
      }
    });
  };

  return (
    <View className="flex-1 bg-base-100">
      <FlatList
        data={files}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16 }}
        renderItem={({ item }) => {
          const isActive = item.id === activeFileId;
          const isHtml = item.name.endsWith('.html');
          const isCss = item.name.endsWith('.css');
          const isJs = item.name.endsWith('.js') || item.name.endsWith('.ts');
          
          let iconName = "document-text-outline";
          let iconColor = colors.secondary;
          if (isHtml) { iconName = "logo-html5"; iconColor = "#e34c26"; }
          else if (isCss) { iconName = "logo-css3"; iconColor = "#264de4"; }
          else if (isJs) { iconName = "logo-javascript"; iconColor = "#f0db4f"; }

          return (
            <View className={`flex-row items-center justify-between p-3 mb-2 rounded-xl ${isActive ? 'bg-primary/10' : 'bg-base-200'}`}>
              <TouchableOpacity
                className="flex-1 flex-row items-center"
                onPress={() => {
                  setActiveFile(item.id);
                  router.push("/code");
                }}
              >
                <Ionicons name={iconName as any} size={24} color={iconColor} />
                <Txt weight={isActive ? "bold" : "medium"} className={`ml-3 ${isActive ? 'text-primary' : 'text-base-content'}`}>
                  {item.name}
                </Txt>
              </TouchableOpacity>
              
              <View className="flex-row items-center space-x-2 gap-2">
                <TouchableOpacity
                  onPress={() => {
                    setRenameTargetId(item.id);
                    setNewFileName(item.name);
                    setIsRenameModalOpen(true);
                  }}
                  className="p-1"
                >
                  <Ionicons name="pencil-outline" size={20} color={colors.secondary} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => confirmDelete(item.id, item.name)}
                  className="p-1"
                >
                  <Ionicons name="trash-outline" size={20} color={colors.error} />
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={() => (
          <View className="flex-1 items-center justify-center py-10">
            <Ionicons name="folder-open-outline" size={48} color={colors.base300} />
            <Txt variant="md" className="text-secondary mt-4 text-center">
              No files found.{'\n'}Create one to get started.
            </Txt>
          </View>
        )}
      />

      {/* Modals for Create/Rename */}
      <Modal visible={isCreateModalOpen || isRenameModalOpen} transparent animationType="fade">
        <View className="flex-1 bg-black/50 items-center justify-center px-4">
          <View className="bg-base-100 w-full p-6 rounded-2xl">
            <Txt variant="lg" weight="bold" className="mb-4 text-base-content">
              {isCreateModalOpen ? "Create New File" : "Rename File"}
            </Txt>
            <TextInput
              className="bg-base-200 px-4 py-3 rounded-xl text-base-content mb-6"
              value={newFileName}
              onChangeText={setNewFileName}
              placeholder="e.g. index.html, App.js"
              placeholderTextColor={colors.secondary}
              autoFocus
              autoCapitalize="none"
              selectionColor={colors.primary}
            />
            <View className="flex-row justify-end gap-4">
              <TouchableOpacity onPress={() => {
                setIsCreateModalOpen(false);
                setIsRenameModalOpen(false);
              }}>
                <Txt variant="md" className="text-secondary p-2">Cancel</Txt>
              </TouchableOpacity>
              <TouchableOpacity onPress={isCreateModalOpen ? handleCreateFile : handleRenameFile}>
                <Txt variant="md" weight="bold" className="text-primary p-2">
                  {isCreateModalOpen ? "Create" : "Save"}
                </Txt>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* FABs */}
      <View className="absolute bottom-6 right-6 space-y-4">
        <TouchableOpacity
          onPress={handleExportAndClear}
          className="bg-error w-14 h-14 rounded-full items-center justify-center shadow-lg mb-3"
          style={{ elevation: 5 }}
        >
          <Ionicons name="share-outline" size={24} color={colors.primaryContent} />
        </TouchableOpacity>
        
        <TouchableOpacity
          onPress={handleImportFile}
          className="bg-secondary w-14 h-14 rounded-full items-center justify-center shadow-lg mb-3"
          style={{ elevation: 5 }}
        >
          <Ionicons name="cloud-download-outline" size={24} color={colors.primaryContent} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            setNewFileName("");
            setIsCreateModalOpen(true);
          }}
          className="bg-primary w-14 h-14 rounded-full items-center justify-center shadow-lg"
          style={{ elevation: 5 }}
        >
          <Ionicons name="add" size={28} color={colors.primaryContent} />
        </TouchableOpacity>
      </View>

      {/* Confirmation Toast */}
      {confirmToastState && (
        <ConfirmationToast
          name={confirmToastState.name}
          message={confirmToastState.message}
          fun={confirmToastState.fun}
          setShow={() => setConfirmToastState(null)}
        />
      )}
    </View>
  );
}
