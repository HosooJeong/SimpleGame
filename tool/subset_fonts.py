"""배포용 폰트 복사본에 Canvas 웹 화면에서 사용하는 글자만 남긴다."""

import pathlib
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

# 한국어 본문에서 흔히 쓰는 기호 — 소스에 없더라도 미리 넣어둔다.
# 기호 몇 개는 용량에 거의 영향이 없고, 원본에 없는 글리프는 그냥 무시된다.
EXTRA_SYMBOLS = '·–—…‘’“”×÷℃％「」『』〈〉《》•→←↑↓'


def chars_in_sources(site):
    chars = set()
    for pattern in ("*.js", "*.html", "*.css"):
        for path in site.glob(pattern):
            chars.update(path.read_text(encoding="utf-8"))
    return {ch for ch in chars if ch.isprintable() and not ch.isspace()}


def freeze_timestamps(font):
    """head 테이블의 수정 시각을 고정한다.

    fontTools 는 저장할 때 현재 시각을 적기 때문에, 같은 입력으로 서브셋해도
    결과 바이트가 매번 달라진다. 서비스워커의 자산 캐시 키를 산출물 해시로
    잡고 있어서 그대로 두면 배포마다 캐시가 무효화돼 분리한 의미가 없어진다.

    필드를 지우는 것만으로는 부족하다. recalcTimestamp 가 켜져 있으면 compile
    시점에 현재 시각으로 다시 덮어쓴다.
    """
    font.recalcTimestamp = False
    if 'head' in font:
        font['head'].created = 0
        font['head'].modified = 0


def coverage(path):
    font = TTFont(path)
    covered = set()
    for table in font['cmap'].tables:
        covered |= {chr(code) for code in table.cmap}
    font.close()
    return covered


def main():
    if len(sys.argv) != 2:
        raise SystemExit('사용: python tool/subset_fonts.py <배포용 폰트 디렉터리>')

    font_dir = pathlib.Path(sys.argv[1]).resolve()
    repo_root = pathlib.Path(__file__).resolve().parent.parent

    if not font_dir.is_dir():
        raise SystemExit(f'폰트 디렉터리를 찾을 수 없음: {font_dir}')

    used = chars_in_sources(repo_root / 'site')
    keep = used | {chr(code) for code in range(0x21, 0x7F)} | set(EXTRA_SYMBOLS)
    print(f'소스 사용 문자 {len(used):,}자, 유지 대상 {len(keep):,}자')

    fonts = sorted(
        p for p in font_dir.iterdir() if p.suffix.lower() in ('.otf', '.ttf')
    )
    if not fonts:
        raise SystemExit(f'서브셋할 폰트가 없음: {font_dir}')

    text = ''.join(sorted(keep))
    total_before = total_after = 0

    for path in fonts:
        before = path.stat().st_size
        original = coverage(path)

        font = TTFont(path)
        options = subset.Options()
        options.layout_features = ['*']
        options.name_IDs = ['*']
        options.notdef_outline = True
        subsetter = subset.Subsetter(options=options)
        subsetter.populate(text=text)
        subsetter.subset(font)
        freeze_timestamps(font)
        font.save(path)
        font.close()

        # 원본에 있었는데 서브셋에서 사라진 글자가 있으면 화면에 □로 나온다.
        # 원본이 애초에 갖고 있지 않던 글자는 서브셋 탓이 아니므로 제외한다.
        lost = (used & original) - coverage(path)
        if lost:
            raise SystemExit(
                f'{path.name}: 소스에 쓰이는 글자 {len(lost)}자가 사라졌다 — '
                f'{"".join(sorted(lost))[:40]}'
            )

        after = path.stat().st_size
        total_before += before
        total_after += after
        print(
            f'  {path.name:32} {before / 1024:8.0f} KB -> {after / 1024:7.0f} KB'
            f'  ({after / before * 100:4.1f}%)'
        )

    print(
        f'합계 {total_before / 1024 / 1024:.2f} MB -> '
        f'{total_after / 1024 / 1024:.2f} MB '
        f'({total_after / total_before * 100:.1f}%)'
    )
    print('검증 통과: 소스에 쓰이는 글자가 모두 남아있다')


if __name__ == '__main__':
    main()
