from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from starlette.background import BackgroundTask
import os, cv2, tempfile, shutil, base64, numpy as np
from ultralytics import YOLO
import io
from PIL import Image
from datetime import datetime
import time

model_path = os.path.join(os.path.dirname(__file__), 'best_custom.pt') 
model = YOLO(model_path)
model.info()
log_list = []

# การจำแนกประเภทการโกง
CHEATING_CLASSES = {
    'cheating': 'การโกง',
    'fraud': 'การทุจริต', 
    'cheat': 'การโกง',
    'looking_around': 'มองไปรอบๆ (ต้องสงสัย)',
    'phone': 'ใช้โทรศัพท์',
    'talking': 'พูดคุย',
    'writing': 'เขียนคำตอบ (ปกติ)',
    'reading': 'อ่านข้อสอบ (ปกติ)',
    'thinking': 'คิด (ปกติ)'
}

def classify_action(class_name, confidence):
    """จำแนกว่าเป็นการโกงหรือไม่"""
    class_lower = class_name.lower()
    
    # การโกงแน่นอน (confidence > 50%)
    high_fraud = ['cheating', 'fraud', 'cheat']
    if any(fraud in class_lower for fraud in high_fraud) and confidence > 50:
        return 'fraud', 'สูง', CHEATING_CLASSES.get(class_lower, class_name)
    
    # การกระทำต้องสงสัย (confidence > 60%)
    suspicious = ['looking_around', 'phone', 'talking']
    if any(sus in class_lower for sus in suspicious) and confidence > 60:
        return 'suspicious', 'ปานกลาง', CHEATING_CLASSES.get(class_lower, class_name)
    
    # การกระทำปกติ
    normal = ['writing', 'reading', 'thinking']
    if any(norm in class_lower for norm in normal):
        return 'normal', 'ต่ำ', CHEATING_CLASSES.get(class_lower, class_name)
    
    # ไม่ระบุ - ให้ดูจาก confidence
    if confidence > 70:
        return 'suspicious', 'ปานกลาง', class_name
    else:
        return 'normal', 'ต่ำ', class_name

def Videolern(input_path: str, output_path: str):
    global log_list
    log_list = []  # resetlog

    cap = cv2.VideoCapture(input_path)
    if not cap.isOpened():
        print("Error: Could not open video.")
        return False, "Could not open video."

    frame_width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    frame_height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS)

    fourcc = cv2.VideoWriter_fourcc(*'avc1')
    out = cv2.VideoWriter(output_path, fourcc, fps, (frame_width, frame_height))

    while cap.isOpened():
        ret, frame = cap.read()
        if not ret:
            break

        results = model(frame)
        if results and len(results) > 0:
            processed_frame = results[0].plot()

        boxes = results[0].boxes
        if boxes is not None and len(boxes) > 0:
            timestamp = round(cap.get(cv2.CAP_PROP_POS_MSEC) / 1000, 2)
            for box in boxes:
                cls_id = int(box.cls.cpu().numpy())
                class_name = results[0].names[cls_id]
                conf = float(box.conf.cpu().numpy())  # ดึง confidence
                percent = round(conf * 100, 1)       # แปลงเป็นเปอร์เซ็นต์
                log_list.append({
                    "time": timestamp,
                    "class": class_name,
                    "percent": percent
                })
        else:
            processed_frame = frame

        out.write(processed_frame)

    cap.release()
    out.release()
    cv2.destroyAllWindows()
    return True, "Processing successful."



def cleanup_file(*paths: str):
    for path in paths:
        if os.path.exists(path):
            os.unlink(path)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # เปิดให้ทุก origin สำหรับการทดสอบ
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.post("/process-video")
async def process_video_endpoint(file: UploadFile = File(...)):
    input_path = None
    output_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as temp_input:
            shutil.copyfileobj(file.file, temp_input)
            input_path = temp_input.name

        with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as temp_output:
            output_path = temp_output.name

        success, message = Videolern(input_path, output_path)
        if not success:
            return {"error": message}

        background_task = BackgroundTask(cleanup_file, input_path, output_path)
        return FileResponse(
            path=output_path,
            media_type="video/mp4",
            filename=f"processed_{file.filename}",
            background=background_task
        )

    except Exception as e:
        if input_path and os.path.exists(input_path):
            os.unlink(input_path)
        if output_path and os.path.exists(output_path):
            os.unlink(output_path)
        return {"error": f"An error occurred: {e}"}

@app.get("/get-logs")
async def get_logs():
    return JSONResponse({"results": log_list})

@app.post("/detect-frame")
async def detect_frame(file: UploadFile = File(...)):
    """
    ตรวจจับการกระทำในเฟรมเดียว สำหรับ real-time detection
    """
    try:
        # อ่านไฟล์รูปภาพ
        contents = await file.read()
        
        # แปลง bytes เป็น numpy array
        nparr = np.frombuffer(contents, np.uint8)
        frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if frame is None:
            return JSONResponse({"error": "Cannot decode image"}, status_code=400)
        
        # ทำการตรวจจับด้วย YOLO model
        start_time = time.time()
        results = model(frame)
        detection_time = round((time.time() - start_time) * 1000, 2)  # ms
        
        detections = []
        fraud_detected = False
        suspicious_detected = False
        fraud_count = 0
        suspicious_count = 0
        
        if results and len(results) > 0:
            boxes = results[0].boxes
            if boxes is not None and len(boxes) > 0:
                for box in boxes:
                    cls_id = int(box.cls.cpu().numpy())
                    class_name = results[0].names[cls_id]
                    conf = float(box.conf.cpu().numpy())
                    percent = round(conf * 100, 1)
                    
                    # จำแนกประเภทการกระทำ
                    action_type, risk_level, thai_name = classify_action(class_name, percent)
                    
                    # สร้างข้อมูล detection
                    detection = {
                        "class": class_name,
                        "thai_name": thai_name,
                        "confidence": percent,
                        "action_type": action_type,
                        "risk_level": risk_level,
                        "bbox": box.xyxy[0].cpu().numpy().tolist()  # [x1, y1, x2, y2]
                    }
                    detections.append(detection)
                    
                    # นับจำนวนการโกงและกิจกรรมต้องสงสัย
                    if action_type == 'fraud':
                        fraud_detected = True
                        fraud_count += 1
                    elif action_type == 'suspicious':
                        suspicious_detected = True
                        suspicious_count += 1
        
        # คำนวณระดับความเสี่ยงรวม
        total_risk_score = (fraud_count * 3) + (suspicious_count * 1)
        if total_risk_score >= 3:
            overall_risk = 'สูง'
        elif total_risk_score >= 1:
            overall_risk = 'ปานกลาง'
        else:
            overall_risk = 'ต่ำ'
        
        return JSONResponse({
            "success": True,
            "timestamp": datetime.now().isoformat(),
            "detection_time_ms": detection_time,
            "fraud_detected": fraud_detected,
            "suspicious_detected": suspicious_detected,
            "fraud_count": fraud_count,
            "suspicious_count": suspicious_count,
            "overall_risk": overall_risk,
            "risk_score": total_risk_score,
            "detections": detections,
            "total_detections": len(detections)
        })
        
    except Exception as e:
        return JSONResponse({"error": f"Detection failed: {str(e)}"}, status_code=500)



