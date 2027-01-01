import { View, TouchableOpacity } from "react-native";
import React from "react";
import { Txt } from "./Typography";

import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";

interface ConfirmationToastProps {
  name: string;
  message: string;
  fun: () => void;
  setShow: (show: boolean) => void;
}

export default function ConfirmationToast({
  name,
  message,
  fun,
  setShow,
}: ConfirmationToastProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];

  const ok = () => {
    fun();
    setShow(false);
  };

  const isDark = colorScheme === "dark";

  return (
    <View className="absolute top-[50%] left-[50%] -translate-x-[50%] -translate-y-[50%] w-[90%]">
      <View
        className="my-4 pt-8"
        style={{
          backgroundColor: isDark ? colors.base200 : colors.base100,
          borderWidth: 1,
          borderColor: colors.base300,
          borderRadius: 20,
          shadowColor: "#000",
          shadowOffset: {
            width: 0,
            height: 4,
          },
          shadowOpacity: isDark ? 0.45 : 0.1,
          shadowRadius: 8,
          elevation: 8,
        }}
      >
        <View className="justify-center items-center px-8">
          <Txt variant="xl">{name}</Txt>
          <Txt variant="sm" className="mt-4" style={{ textAlign: "center" }}>
            {message}
          </Txt>
        </View>
        <View
          className="flex-row mt-8"
          style={{ borderTopWidth: 1, borderTopColor: colors.base300 }}
        >
          <TouchableOpacity
            className="w-[50%] justify-center items-center h-20"
            style={{ borderRightWidth: 1, borderRightColor: colors.base300 }}
            onPress={() => setShow(false)}
          >
            <Txt variant="md" t="common.cancel">
              Cancel
            </Txt>
          </TouchableOpacity>
          <TouchableOpacity
            className="w-[50%] justify-center items-center"
            style={{ borderLeftWidth: 1, borderLeftColor: colors.base300 }}
            onPress={ok}
          >
            <Txt variant="md" t="common.confirm">
              Ok
            </Txt>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
