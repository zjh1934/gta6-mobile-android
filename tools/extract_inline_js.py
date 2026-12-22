#!/usr/bin/env python3
# r147：从 index.html 抽出内联 <script> 内容，交给 node --check（现成语法检查器）
import re, sys
src = sys.argv[1] if len(sys.argv) > 1 else 'android_app/app/src/main/assets/index.html'
html = open(src, encoding='utf-8').read()
blocks = re.findall(r'<script>(.*?)</script>', html, re.S)
assert blocks, 'index.html 没有内联 script'
sys.stdout.write('\n'.join(blocks) + '\n')
