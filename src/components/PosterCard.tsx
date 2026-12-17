import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { imageUrl, type TitleSummary } from '../api/tmdb';
import { createStyles, fonts, radius } from '../theme';

export const POSTER_W = 116;
export const POSTER_H = 174;

export function PosterArt({
  path,
  title,
  width,
  height,
}: {
  path: string | null;
  title: string;
  width: number;
  height: number;
}) {
  const styles = useStyles();
  const uri = imageUrl(path, width > 200 ? 'w780' : 'w342');
  return (
    <View style={[styles.art, { width, height }]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      ) : (
        <Text style={styles.fallback} numberOfLines={3}>
          {title}
        </Text>
      )}
    </View>
  );
}

export function openTitle(item: Pick<TitleSummary, 'type' | 'id'>) {
  router.push({ pathname: '/title/[type]/[id]', params: { type: item.type, id: String(item.id) } });
}

export function PosterCard({ item }: { item: TitleSummary }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${item.title}${item.year ? `, ${item.year}` : ''}`}
      onPress={() => openTitle(item)}
      // Fixed width so long titles truncate instead of widening the card.
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
    >
      <View>
        <PosterArt path={item.posterPath} title={item.title} width={POSTER_W} height={POSTER_H} />
        {item.rating > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>★ {item.rating.toFixed(1)}</Text>
          </View>
        )}
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {item.title}
      </Text>
    </Pressable>
  );
}

const useStyles = createStyles((colors) => ({
  card: { width: POSTER_W, gap: 8 },
  art: {
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
    justifyContent: 'flex-end',
    padding: 10,
  },
  fallback: { color: colors.text, fontFamily: fonts.display, fontSize: 15 },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  badgeText: { color: colors.text, fontFamily: fonts.bodyBold, fontSize: 11 },
  title: { color: colors.textDim, fontFamily: fonts.bodyMedium, fontSize: 13 },
}));
