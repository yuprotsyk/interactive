"""Еталони для tests/pascal.mjs: math.comb. Запуск: python3 tools/gen_pascal_fixtures.py"""
import json, math
out = {"pascal": {str(n): [str(math.comb(n, k)) for k in range(n + 1)] for n in range(0, 41)}}
json.dump(out, open("tests/fixtures/pascal.json", "w"), indent=1)
print("ok")
