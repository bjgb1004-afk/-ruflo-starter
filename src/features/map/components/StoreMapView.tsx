import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Marker, type Region } from "react-native-maps";
import ClusteredMapView from "react-native-map-clustering";
import * as Location from "expo-location";
import { reportError } from "@/lib/errorLog";
import type { NearbyStoreRow } from "@/types/database.types";
import { colors, radius } from "@/constants/theme";
import { Compass } from "./Compass";

// 구글맵 SDK가 기본으로 깔아주는 편의점/식당 등 POI 아이콘을 숨긴다. 이 아이콘들을 누르면
// 우리 앱과 무관하게 구글맵 자체의 "앱으로 열기" 동작이 발생해 "Google 지도가 설치되어
// 있지 않습니다" 같은 안내가 뜨는 원인이 된다 — 우리 판매점 마커만 누르게 하기 위함.
const MAP_STYLE = [
  { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "poi.business", stylers: [{ visibility: "off" }] },
  { featureType: "transit", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
];

interface Props {
  center: { latitude: number; longitude: number };
  stores: NearbyStoreRow[];
  onPressStore?: (storeId: string) => void;
  onRegionChangeComplete?: (region: Region) => void;
  // 정렬 버튼을 누르면 이 좌표로 지도가 이동한다(매번 새 객체를 넘겨야 같은 좌표를
  // 다시 눌러도 재이동이 트리거된다). delta는 정렬 모드별로 다르게 줘서, 직전 정렬과
  // 목적지 좌표가 우연히 같더라도 확대 정도가 달라져 이동했다는 게 눈에 보이게 한다.
  focusCoordinate?: { latitude: number; longitude: number; delta: number } | null;
  // 추천순 상위 1~3위 매장 id → 순위(1|2|3). "추천순이 뭘 기준으로 하는지 모르겠다"는
  // 피드백에 안내 문구 대신 지도 위에 직접 순위 배지로 보여주는 방식으로 대응한다.
  topRecommendRanks?: Map<string, 1 | 2 | 3>;
  favoriteIds?: Set<string>;
  newWinnerIds?: Set<string>;
  /** 나침반에서 붉게 칠할 방향("북쪽" 등). 내 사주에서 들어왔을 때만 온다. */
  luckyDirection?: string;
}

type MarkerBadge = { type: "rank"; rank: 1 | 2 | 3 } | { type: "new" } | { type: "favorite" } | { type: "default" };

const RANK_BADGE_COLOR: Record<1 | 2 | 3, string> = {
  1: colors.goldBright,
  2: colors.silver,
  3: colors.bronze,
};

/**
 * 마커 그림이 다 그려질 때까지만 true. 처음부터 false면 그리기 전에 사진이 찍혀 "빈 마커"로
 * 굳는다 - 순위 배지 말고는 판매점이 하나도 안 보이던 원인이다(2026-12-26 실기기 확인).
 * 계속 true로 두면 마커마다 쉬지 않고 다시 그려 느려지므로 잠깐 뒤에 끈다.
 */
function useTracksUntilDrawn(): boolean {
  const [tracks, setTracks] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setTracks(false), 1000);
    return () => clearTimeout(timer);
  }, []);
  return tracks;
}

interface ClusterProps {
  geometry: { coordinates: [number, number] };
  properties: { point_count: number };
  onPress: () => void;
}

/** 몰려 있는 판매점을 묶은 숫자 동그라미. 라이브러리 기본 것은 위 함정에 걸려 안 보인다. */
function ClusterPin({ geometry, properties, onPress }: ClusterProps) {
  const tracks = useTracksUntilDrawn();
  return (
    <Marker
      coordinate={{ latitude: geometry.coordinates[1], longitude: geometry.coordinates[0] }}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={5}
      onPress={onPress}
      tracksViewChanges={tracks}
    >
      <View style={styles.cluster}>
        <Text style={styles.clusterText}>{properties.point_count}</Text>
      </View>
    </Marker>
  );
}

const renderCluster = (cluster: ClusterProps & { id: number }) => (
  <ClusterPin key={`cluster-${cluster.id}-${cluster.properties.point_count}`} {...cluster} />
);

const StoreMarker = memo(function StoreMarker({
  store,
  onPress,
  badge,
}: {
  store: NearbyStoreRow;
  onPress?: (storeId: string) => void;
  badge: MarkerBadge;
}) {
  // 마커를 누르면 바로 상세페이지로 이동한다 (한 단계 축약).
  const handleMarkerPress = useCallback(() => onPress?.(store.store_id), [onPress, store.store_id]);
  const tracks = useTracksUntilDrawn();
  const pin =
    badge.type === "rank" ? (
      <View style={[styles.pinRank, { backgroundColor: RANK_BADGE_COLOR[badge.rank] }]}>
        <Text style={styles.pinRankText}>{badge.rank}</Text>
      </View>
    ) : badge.type === "new" ? (
      <View style={styles.pinNew}>
        <Text style={styles.pinNewText}>🎉</Text>
      </View>
    ) : badge.type === "favorite" ? (
      <View style={styles.pinFavorite}>
        <Text style={styles.pinFavoriteText}>⭐</Text>
      </View>
    ) : (
      <View style={styles.pinDefault} />
    );

  // 마커 겹침 순서를 store 배열 순서(우연한 렌더 순서)에 맡기면, 1등과 2등이 가까이 있을 때
  // 어느 쪽이 위로 올라올지 예측할 수 없다("2등이 1등 위로 나온다" 재현 보고). 배지 우선순위로
  // 명시적인 zIndex를 줘서, 겹치더라도 항상 더 중요한 배지(순위가 낮을수록/특수배지일수록)가
  // 위에 그려지게 한다.
  const zIndex = badge.type === "rank" ? 40 - badge.rank : badge.type === "new" || badge.type === "favorite" ? 10 : 0;

  return (
    <Marker
      coordinate={{ latitude: store.latitude, longitude: store.longitude }}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={zIndex}
      onPress={handleMarkerPress}
      // react-native-maps의 잘 알려진 함정: tracksViewChanges=false인 커스텀 View 마커는
      // 레이아웃이 끝나기 전에 스냅샷이 찍히면 그대로 "빈 마커"로 굳어버릴 수 있다.
      // cluster={false}로 클러스터링에서 제외해도 배지가 안 보인다는 재현 보고를 받고 나서
      // 이 케이스일 가능성이 높다고 판단 - 순위 배지는 화면에 최대 3개뿐이라 계속 다시
      // 그려도(true) 성능 부담이 없어, 이 배지에 한해서만 예외적으로 켜둔다.
      tracksViewChanges={badge.type === "rank" || tracks}
      // react-native-map-clustering은 기본적으로 모든 Marker를 클러스터링 대상으로 삼아,
      // 주변에 매장이 몰려있으면 1/2/3등 배지 마커까지 숫자 뭉치(cluster) 안에 흡수되어
      // 화면에서 사라져버린다("코드는 있는데 지도엔 안 보임"의 원인). 순위 배지는 사용자가
      // 반드시 눈으로 확인해야 하는 정보라 클러스터링 대상에서 제외한다.
      // cluster는 react-native-map-clustering이 런타임에 props에서 직접 읽는 확장 prop이라
      // react-native-maps의 MapMarkerProps 타입 선언에는 없다 - as any로 우회한다.
      {...({ cluster: badge.type !== "rank" } as any)}
    >
      {pin}
    </Marker>
  );
});

// 지도 컴포넌트 (react-native-maps + react-native-map-clustering 사용)
// Android는 Google Maps, iOS는 Apple Maps(react-native-maps 기본값). 지도 공급자를
// 교체할 경우 이 컴포넌트만 대체하면 되도록 화면 코드와 분리했다.
// 판매점이 밀집된 지역에서 마커가 겹쳐 렌더링 비용이 커지는 것을 막기 위해 클러스터링 적용.
export const StoreMapView = memo(function StoreMapView({
  center,
  stores,
  onPressStore,
  onRegionChangeComplete,
  focusCoordinate,
  topRecommendRanks,
  favoriteIds,
  newWinnerIds,
  luckyDirection,
}: Props) {
  const mapRef = useRef<MapView>(null);

  useEffect(() => {
    if (!focusCoordinate) return;
    mapRef.current?.animateToRegion(
      {
        latitude: focusCoordinate.latitude,
        longitude: focusCoordinate.longitude,
        latitudeDelta: focusCoordinate.delta,
        longitudeDelta: focusCoordinate.delta * 0.5,
      },
      500,
    );
  }, [focusCoordinate]);

  // 현재 위치 버튼 토글: 1회 탭 시 현재 위치로 이동 + 추적 모드 ON(이후 위치가 바뀔 때마다
  // 지도가 계속 따라감), 다시 탭하면 추적 모드 OFF(구독 해제, 지도는 사용자가 둔 자리에 그대로 유지).
  const [isTracking, setIsTracking] = useState(false);
  const watchSubscriptionRef = useRef<Location.LocationSubscription | null>(null);
  // handleToggleTracking의 await 구간(권한요청/현재위치/구독시작) 도중 화면이 unmount되면,
  // unmount 시점엔 아직 구독 객체가 없어 cleanup이 정리하지 못하고, await가 끝난 뒤에야
  // watchSubscriptionRef에 할당되어 영원히 해제되지 않는 누수가 생긴다. 각 await 이후
  // 이 플래그를 확인해 unmount 후에는 구독을 만들자마자 바로 해제한다.
  const isMountedRef = useRef(true);
  // handleToggleTracking은 권한요청~구독시작까지 여러 await를 거치는데(실기기에서 수백ms),
  // 그 사이 버튼을 빠르게 다시 누르면 isTracking state가 아직 갱신 전이라 두 번째 탭도
  // 똑같이 "시작" 분기로 들어가 구독이 중복 생성되거나, "탭1 시작 중 → 탭2 정지" 순서일 때
  // stopTracking이 아직 null인 watchSubscriptionRef를 지워봤자 no-op이고 탭1의 구독은
  // 화면엔 "정지됨"으로 보이는 채 계속 살아남는 누수가 생겼다. 진행 중 플래그로 재진입을
  // 막고, 시작 도중 정지 요청이 들어오면 구독이 만들어지자마자 바로 정리한다.
  const startInFlightRef = useRef(false);
  const stopRequestedRef = useRef(false);

  const stopTracking = useCallback(() => {
    if (startInFlightRef.current) {
      stopRequestedRef.current = true;
      setIsTracking(false);
      return;
    }
    watchSubscriptionRef.current?.remove();
    watchSubscriptionRef.current = null;
    setIsTracking(false);
  }, []);

  const handleToggleTracking = useCallback(async () => {
    if (watchSubscriptionRef.current || isTracking) {
      stopTracking();
      return;
    }
    if (startInFlightRef.current) return; // 시작 처리 중 중복 탭 - 무시
    startInFlightRef.current = true;
    stopRequestedRef.current = false;

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!isMountedRef.current || status !== "granted") return;

      // 앱 권한은 허용됐어도 기기 상단바에서 위치 서비스(GPS) 자체를 꺼둔 경우
      // getCurrentPositionAsync가 응답 없이 멈추거나 모호한 오류를 던져 "눌렀는데 반응 없음"으로
      // 보인다. 미리 확인해 명확한 안내를 준다.
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!isMountedRef.current) return;
      if (!servicesEnabled) {
        Alert.alert("위치 서비스 꺼짐", "기기의 위치 서비스(GPS)를 켜주세요.");
        return;
      }

      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (!isMountedRef.current || stopRequestedRef.current) return;
      mapRef.current?.animateToRegion(
        {
          latitude: current.coords.latitude,
          longitude: current.coords.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.005,
        },
        500,
      );
      setIsTracking(true);

      const subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 3000, distanceInterval: 15 },
        (loc) => {
          mapRef.current?.animateCamera(
            { center: { latitude: loc.coords.latitude, longitude: loc.coords.longitude } },
            { duration: 500 },
          );
        },
      );
      // unmount됐거나, 시작 처리 도중(권한/GPS 대기 중) 사용자가 정지를 눌렀으면 방금
      // 만든 구독을 그대로 살려두지 않고 즉시 해제한다 - 버튼은 "정지됨"인데 GPS 워치는
      // 계속 도는 누수를 막기 위함.
      if (!isMountedRef.current || stopRequestedRef.current) {
        subscription.remove();
        setIsTracking(false);
        return;
      }
      watchSubscriptionRef.current = subscription;
    } catch (err) {
      reportError(err, "map-location-tracking");
      if (isMountedRef.current) {
        Alert.alert("위치를 가져올 수 없어요", "잠시 후 다시 시도해 주세요.");
        setIsTracking(false);
      }
    } finally {
      startInFlightRef.current = false;
    }
  }, [isTracking, stopTracking]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      watchSubscriptionRef.current?.remove();
      watchSubscriptionRef.current = null;
    };
  }, []);

  const initialRegion = useMemo(
    () => ({
      latitude: center.latitude,
      longitude: center.longitude,
      latitudeDelta: 0.0922,
      longitudeDelta: 0.0421,
    }),
    // 최초 진입 시 위치만 기준으로 잡고, 이후 위치 변경으로 지도가 재센터링되지 않도록 고정
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // 지도를 돌린 각도. 나침반이 같이 돌아야 진짜 북쪽을 가리킨다.
  const [heading, setHeading] = useState(0);
  const handleRegionChangeComplete = useCallback(
    (region: Region) => {
      onRegionChangeComplete?.(region);
      mapRef.current
        ?.getCamera()
        .then((camera) => isMountedRef.current && setHeading(camera.heading))
        .catch(() => {});
    },
    [onRegionChangeComplete],
  );
  const faceNorth = useCallback(() => mapRef.current?.animateCamera({ heading: 0 }, { duration: 300 }), []);

  // 나침반이 도는 것만으로 마커 묶음을 다시 계산하지 않게 따로 기억해 둔다.
  const markers = useMemo(
    () =>
      stores.map((store) => {
        const rank = topRecommendRanks?.get(store.store_id);
        const badge: MarkerBadge = rank
          ? { type: "rank", rank }
          : newWinnerIds?.has(store.store_id)
            ? { type: "new" }
            : favoriteIds?.has(store.store_id)
              ? { type: "favorite" }
              : { type: "default" };
        // key에 store_id만 쓰면, 지도를 이동해 top3(rank)에 들고 나는 매장의 배지 타입이
        // 바뀌어도 React가 같은 마커를 "업데이트"로 재사용한다 - 그러면 그 네이티브 마커 뷰가
        // tracksViewChanges 켜짐/꺼짐 전환 도중의 스냅샷(빈 사각형)에 굳어버릴 수 있다(위
        // tracksViewChanges 주석의 함정과 같은 원인, 다른 트리거). 배지가 바뀌면 마커를 아예
        // 새로 마운트시켜 네이티브 뷰를 새로 만들게 하면 이 경합 자체가 생기지 않는다.
        const badgeKey = badge.type === "rank" ? `rank-${badge.rank}` : badge.type;
        return <StoreMarker key={`${store.store_id}-${badgeKey}`} store={store} onPress={onPressStore} badge={badge} />;
      }),
    [stores, topRecommendRanks, newWinnerIds, favoriteIds, onPressStore],
  );
  return (
    <View style={styles.container}>
      <ClusteredMapView
        ref={mapRef}
        style={styles.map}
        initialRegion={initialRegion}
        onRegionChangeComplete={handleRegionChangeComplete}
        customMapStyle={MAP_STYLE}
        showsUserLocation
        showsMyLocationButton={false}
        showsCompass={false}
        radius={60}
        minPoints={3}
        renderCluster={renderCluster}
      >
        {markers}
      </ClusteredMapView>
      <Compass heading={heading} highlight={luckyDirection} onPress={faceNorth} />
      <Pressable
        style={styles.locationButton}
        onPress={handleToggleTracking}
        hitSlop={8}
      >
        <View style={styles.locationButtonIconBorder}>
          <Text style={styles.locationButtonIcon}>+</Text>
        </View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },
  // 하단(TopStoresCarousel 카드)에 있으면 카드에 가려 안 보인다는 신고 - 지도 우측
  // 상단으로 옮겨서 카드 개수/높이가 바뀌어도 겹칠 일이 없게 한다.
  locationButton: {
    position: "absolute",
    right: 16,
    top: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  locationButtonIconBorder: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.goldBright,
    alignItems: "center",
    justifyContent: "center",
  },
  locationButtonIcon: { fontSize: 20, fontWeight: "700", color: colors.goldBright, lineHeight: 20 },
  // 순위 1~3위: 랭킹 탭과 같은 언어(금/은/동 사각 배지)로 지도 위에도 표시해서
  // "추천순이 뭘 기준으로 하는지" 설명 문구 없이도 바로 눈에 보이게 한다.
  pinRank: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  pinRankText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  // "회색/주황 일반 마커": 신규 당첨(주목할 이벤트)은 주황, 그냥 즐겨찾기는 골드 테두리,
  // 아무 특이사항 없는 매장은 아주 옅은 회색 점으로 시각적 위계를 준다.
  pinNew: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.orange,
    alignItems: "center",
    justifyContent: "center",
  },
  pinNewText: { fontSize: 13 },
  pinFavorite: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.goldBright,
    alignItems: "center",
    justifyContent: "center",
  },
  pinFavoriteText: { fontSize: 13 },
  cluster: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 6,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: "#fff",
    backgroundColor: colors.seal,
    alignItems: "center",
    justifyContent: "center",
  },
  clusterText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  pinDefault: {
    width: 14,
    height: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.rankNeutral,
    borderWidth: 2,
    borderColor: "#fff",
  },
  callout: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    padding: 10,
    minWidth: 160,
    maxWidth: 240,
    borderWidth: 1,
    borderColor: colors.border,
  },
  calloutName: { fontSize: 14, fontWeight: "700", color: colors.textPrimary },
  calloutAddress: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  calloutWalk: { fontSize: 11, color: colors.orange, marginTop: 4, fontWeight: "600" },
  calloutHint: { fontSize: 11, color: colors.primary, marginTop: 6, fontWeight: "600" },
});
