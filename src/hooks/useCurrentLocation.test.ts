import { act, renderHook, waitFor } from "@testing-library/react-native";
import * as Location from "expo-location";
import { useCurrentLocation } from "./useCurrentLocation";

jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: "granted", canAskAgain: true })),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));
const last = Location.getLastKnownPositionAsync as jest.Mock;
const current = Location.getCurrentPositionAsync as jest.Mock;

it("GPS를 기다리는 동안 기억된 위치를 먼저 주고, 새 위치가 오면 바꾼다", async () => {
  let arrive: (v: unknown) => void = () => {};
  last.mockResolvedValue({ coords: { latitude: 1 } });
  current.mockReturnValue(new Promise((r) => (arrive = r)));
  const { result } = renderHook(() => useCurrentLocation());
  act(() => void result.current.request());
  await waitFor(() => expect(result.current.location?.coords.latitude).toBe(1));
  await act(async () => arrive({ coords: { latitude: 2 } }));
  expect(result.current.location?.coords.latitude).toBe(2);
});

it("기억된 위치가 없거나 못 읽어도 새 위치로 뜬다", async () => {
  last.mockRejectedValue(new Error("none"));
  current.mockResolvedValue({ coords: { latitude: 2 } });
  const { result } = renderHook(() => useCurrentLocation());
  await act(() => result.current.request());
  expect(result.current.location?.coords.latitude).toBe(2);
  expect(result.current.error).toBeNull();
});
