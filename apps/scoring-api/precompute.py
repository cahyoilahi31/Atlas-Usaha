import sys
sys.path.insert(0, '.')

from scorer import precompute_city_grid
import asyncio
import os
from dotenv import load_dotenv

load_dotenv('.env')

result = asyncio.run(precompute_city_grid('bandung', 8))
print(f'Computed {len(result["cells"])} cells')