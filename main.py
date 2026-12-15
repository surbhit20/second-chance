from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import memory

app = FastAPI(title="Second Chance")
# Local hackathon demo with no cookies or logins, so any origin may call it.
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)


@app.get("/health")
async def health():
    return {"status": "ok", "memory_count": await memory.count_cases()}
