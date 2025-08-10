import jwt
import bcrypt
import os
from google.oauth2 import id_token
from google.auth.transport.requests import Request
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer
from jwt import ExpiredSignatureError, DecodeError
from datetime import datetime, timedelta

SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = "HS256"
security = HTTPBearer()
# Hash password
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

# Verify password
def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(plain_password.encode(), hashed_password.encode())

# Generate JWT token
def create_jwt_token(email: str) -> str:
    expire = datetime.utcnow() + timedelta(days=7)
    payload = {
        "sub": email,
        "exp": expire
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

# Verify Google OAuth token
def verify_google_token(token: str) -> str | None:
    print(f"Received Token: {token}")
    print(f"Client ID: {os.getenv('VITE_GOOGLE_CLIENT_ID')}")
    idinfo = id_token.verify_oauth2_token(token, Request(), os.getenv("VITE_GOOGLE_CLIENT_ID"))
    print(f"Verified token: {idinfo}")
    return idinfo.get("email")
    # try:
    #     # Fetch the token info from Google's OAuth service directly
    #     idinfo = id_token.verify_oauth2_token(token, Request(), os.getenv("VITE_GOOGLE_CLIENT_ID"))
    #     print(f"Verified token: {idinfo}")

    #     # Check the audience field
    #     if idinfo.get("aud") != os.getenv("VITE_GOOGLE_CLIENT_ID"):
    #         print(f"Invalid audience. Expected {os.getenv('VITE_GOOGLE_CLIENT_ID')}, got {idinfo.get('aud')}")
    #         return None

    #     # Get the user's email
    #     email = idinfo.get("email")
    #     print("Verified email:", email)
    #     return email

    # except ValueError as e:
    #     print(f"Token verification failed: {e}")
    #     return None
    # except Exception as e:
    #     print(f"Unexpected error: {e}")
    #     return None
# Get current user
# Authentication Dependency
def get_current_user(credentials: str = Depends(security)):
    try:
        print(f"Received Credentials: {credentials}")  # Debugging
        token = credentials.credentials  # Extract token
        print(f"Extracted Token: {token}")  # Debugging
        
        decoded_token = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return decoded_token  # This will contain user details from the token
    except ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except DecodeError:
        raise HTTPException(status_code=401, detail="Invalid token")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))