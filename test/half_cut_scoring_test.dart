import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:simple_game/games/half_cut/half_cut_play.dart';

/// 정답을 손으로 계산할 수 있는 도형들로 채점식을 검증한다.
void main() {
  const samples = 160;

  List<double> shape(double Function(double t) f) =>
      List.generate(samples, (i) => f(i / (samples - 1)));

  /// ratio(x) == 0.5 가 되는 x 를 이분법으로 찾는다 (ratio 는 단조증가).
  double solveHalf(List<double> heights) {
    final prefix = buildPrefixArea(heights);
    var lo = 0.0, hi = 1.0;
    for (var i = 0; i < 80; i++) {
      final mid = (lo + hi) / 2;
      if (areaRatioAt(heights, prefix, mid) < 0.5) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return (lo + hi) / 2;
  }

  group('넓이 비율', () {
    test('직사각형은 넓이 비율이 가로 위치와 같다', () {
      final heights = shape((_) => 0.7);
      final prefix = buildPrefixArea(heights);

      for (final x in [0.0, 0.25, 0.5, 0.75, 1.0]) {
        expect(areaRatioAt(heights, prefix, x), closeTo(x, 1e-9),
            reason: 'x=$x');
      }
    });

    test('삼각형(높이 = t)은 넓이가 x²에 비례해 절반이 1/√2', () {
      // 넓이(0..x) = x²/2, 전체 = 1/2 → 비율 = x². 비율 0.5 → x = 1/√2.
      final heights = shape((t) => t.clamp(0.001, 1.0));
      final prefix = buildPrefixArea(heights);

      expect(areaRatioAt(heights, prefix, 0.5), closeTo(0.25, 1e-3));
      expect(solveHalf(heights), closeTo(1 / sqrt2, 1e-3));
    });

    test('양 끝은 정확히 0과 1', () {
      final heights = shape((t) => 0.3 + 0.5 * sin(3 * t));
      final prefix = buildPrefixArea(heights);

      expect(areaRatioAt(heights, prefix, 0.0), 0.0);
      expect(areaRatioAt(heights, prefix, 1.0), closeTo(1.0, 1e-12));
    });

    test('절단선을 오른쪽으로 옮기면 비율이 항상 커진다', () {
      final heights = shape((t) => 0.2 + 0.6 * sin(5 * t).abs() + 0.1 * t);
      final prefix = buildPrefixArea(heights);

      var previous = -1.0;
      for (var i = 0; i <= 400; i++) {
        final ratio = areaRatioAt(heights, prefix, i / 400);
        expect(ratio, greaterThan(previous));
        previous = ratio;
      }
    });

    test('샘플 사이도 보간한다 — 인접 샘플 사이에서 값이 계속 변한다', () {
      final heights = shape((_) => 0.5);
      final prefix = buildPrefixArea(heights);
      // 샘플 간격의 1/4, 1/2 지점이 서로 다른 값이어야 한다.
      const step = 1 / (samples - 1);
      final a = areaRatioAt(heights, prefix, 0.5 * step);
      final b = areaRatioAt(heights, prefix, 0.75 * step);
      expect(b, greaterThan(a));
    });
  });

  group('점수', () {
    test('정확히 반이면 100점', () {
      expect(scoreForRatio(0.5), 100);
    });

    test('끝까지 치우치면 0점', () {
      expect(scoreForRatio(0.0), 0);
      expect(scoreForRatio(1.0), 0);
    });

    test('좌우 대칭', () {
      for (final d in [0.05, 0.1, 0.2, 0.4]) {
        expect(scoreForRatio(0.5 - d), scoreForRatio(0.5 + d), reason: 'd=$d');
      }
    });

    test('멀어질수록 단조 감소', () {
      var previous = 101;
      for (var i = 0; i <= 50; i++) {
        final points = scoreForRatio(0.5 + i / 100);
        expect(points, lessThanOrEqualTo(previous));
        previous = points;
      }
    });
  });

  group('눈으로 정확히 반을 자르면 만점이 나온다', () {
    test('여러 무작위 실루엣에서 100점', () {
      final random = Random(20260901);
      for (var trial = 0; trial < 300; trial++) {
        // 게임의 도형 생성기와 같은 형태.
        final f1 = 0.6 + random.nextDouble() * 0.8;
        final f2 = 1.6 + random.nextDouble() * 1.8;
        final f3 = 3.0 + random.nextDouble() * 2.0;
        final p1 = random.nextDouble() * 2 * pi;
        final p2 = random.nextDouble() * 2 * pi;
        final p3 = random.nextDouble() * 2 * pi;
        final a2 = 0.15 + random.nextDouble() * 0.15;
        final a3 = 0.05 + random.nextDouble() * 0.08;

        final heights = shape((t) => (0.5 +
                0.24 * sin(2 * pi * f1 * t + p1) +
                a2 * sin(2 * pi * f2 * t + p2) +
                a3 * sin(2 * pi * f3 * t + p3))
            .clamp(0.12, 1.0));
        final prefix = buildPrefixArea(heights);

        final x = solveHalf(heights);
        expect(scoreForRatio(areaRatioAt(heights, prefix, x)), 100,
            reason: 'trial $trial');
      }
    });
  });
}
