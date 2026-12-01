import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:simple_game/app/app_scope.dart';
import 'package:simple_game/core/feedback_service.dart';
import 'package:simple_game/core/records_repository.dart';
import 'package:simple_game/core/settings_controller.dart';
import 'package:simple_game/core/share_service.dart';
import 'package:simple_game/games/half_cut/half_cut_definition.dart';
import 'package:simple_game/games/shell/game_session.dart';
import 'package:simple_game/l10n/app_localizations.dart';

void main() {
  Future<void> pumpAt(WidgetTester tester, Size logicalSize) async {
    tester.view.devicePixelRatio = 1.0;
    tester.view.physicalSize = logicalSize;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final settings = SettingsController(prefs)
      ..setSound(false)
      ..setHaptics(false);

    await tester.pumpWidget(
      AppScope(
        settings: settings,
        records: RecordsRepository(prefs),
        fx: FeedbackService(settings),
        share: const ShareService(),
        child: MaterialApp(
          locale: const Locale('ko'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(
            body: SafeArea(
              child: halfCutGame.buildPlay(
                GameSession(
                  fx: FeedbackService(settings),
                  onFinish: (_) {},
                  onAbort: (_) {},
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  // 세로가 짧은 기기에서 카드가 화면 밖으로 밀리지 않는지.
  for (final size in const [
    Size(320, 568), // iPhone SE 1세대
    Size(360, 640), // 보급형 안드로이드
    Size(390, 844), // iPhone 14
    Size(480, 800), // 웹에서 고정되는 최대 폭
  ]) {
    testWidgets('반반 자르기 레이아웃: ${size.width.toInt()}x${size.height.toInt()}',
        (tester) async {
      await pumpAt(tester, size);
      expect(tester.takeException(), isNull);
    });
  }

  // 드래그하는 동안은 위치만 잡히고, 손을 떼는 순간 채점된다.
  testWidgets('드래그를 놓으면 절단선이 확정되고 점수가 나온다', (tester) async {
    await pumpAt(tester, const Size(390, 844));

    // 아직 잡기 전 — 안내 문구
    expect(find.text('도형을 눌러 절단선을 잡으세요'), findsOneWidget);

    // 잡고 옮기는 동안은 점수가 나오지 않는다
    final gesture =
        await tester.startGesture(tester.getCenter(find.byType(CustomPaint).first));
    await gesture.moveBy(const Offset(40, 0));
    await tester.pump();

    expect(find.text('드래그로 옮기고, 놓으면 확정!'), findsOneWidget);
    expect(find.textContaining(RegExp(r'^\d+점!$')), findsNothing);

    // 손을 떼면 확정
    await gesture.up();
    await tester.pump();
    expect(find.textContaining(RegExp(r'^\d+점!$')), findsOneWidget);
  });
}
