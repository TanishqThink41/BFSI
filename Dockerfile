# Stage 1: Build the React frontend
FROM node:18 as frontend-builder

WORKDIR /app/frontend

# Copy the frontend code
COPY frontend/package.json frontend/package-lock.json ./
RUN npm install

COPY frontend/ ./
RUN npm run build

# Stage 2: Build the FastAPI backend
FROM python:3.10-slim as backend

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    libmagic1 \
    file \
    --no-install-recommends && \
    rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy the backend code
COPY backend/ ./backend

# Copy the built frontend files to the backend's static directory
COPY --from=frontend-builder /app/frontend/dist ./backend/static/dist

# Set PYTHONPATH to include the backend directory
ENV PYTHONPATH=/app/backend

# Expose the port for FastAPI
EXPOSE 8000

# Run the FastAPI app
CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000"]