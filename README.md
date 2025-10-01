# Web Action Recognition - Real-time Detection System

ระบบตรวจจับการทุจริตแบบเรียลไทม์ผ่าน webcam

## ✨ ฟีเจอร์ใหม่ที่เพิ่ม

### 🎯 **การตรวจจับแบบเรียลไทม์**
- ตรวจจับการกระทำจากกล้องแบบเรียลไทม์
- ส่งเฟรมไปยัง AI model ทุก 2 วินาที
- แยกแยะการทุจริตและการกระทำปกติ

### 📹 **การจัดการกล้อง**
- สลับระหว่างกล้องในตัวและ Nubwo NWC-500
- แสดงสถานะกล้องปัจจุบัน
- ควบคุมการเปิด/ปิดกล้องแยกจากการตรวจจับ

### 📊 **ระบบ Logging**
- บันทึกเหตุการณ์แบบเรียลไทม์
- แสดงสถิติการตรวจจับ
- กรองข้อมูลตามประเภท (ทุจริต/ปกติ)

## 🚀 วิธีการใช้งาน

### 1. เริ่ม AI Server
```bash
cd server
python test_server.py  # ทดสอบ model ก่อน
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. เปิดเว็บแอปพลิเคชัน
```bash
cd webpage
# เปิดไฟล์ realtime.html ในเบราว์เซอร์
# หรือใช้ live server
python -m http.server 3000
```

### 3. การใช้งานเว็บแอป
1. **เริ่มกล้อง** - กดปุ่ม "เริ่มกล้อง"
2. **สลับกล้อง** - กดปุ่ม "สลับกล้อง" (หากมีหลายตัว)
3. **เริ่มตรวจจับ** - กดปุ่ม "เริ่มตรวจจับ"
4. **ดูผลลัพธ์** - ตรวจสอบใน log และสถิติ

## 🔧 ข้อกำหนดระบบ

### Server Requirements
- Python 3.8+
- FastAPI
- Ultralytics YOLO
- OpenCV
- NumPy
- Pillow

### Client Requirements
- Modern web browser (Chrome, Firefox, Edge)
- Webcam access permission
- Internet connection (for Font Awesome icons)

## 📝 API Endpoints

### POST `/detect-frame`
ตรวจจับการกระทำในเฟรมเดียว
- **Input**: Image file (multipart/form-data)
- **Output**: JSON with detection results

### POST `/process-video`
ประมวลผลวิดีโอทั้งไฟล์
- **Input**: Video file (multipart/form-data)
- **Output**: Processed video file

### GET `/get-logs`
ดึงข้อมูล log จากการประมวลผลวิดีโอ
- **Output**: JSON array of log entries

## 🎨 การทำงานของระบบ

### Frontend (JavaScript)
1. เข้าถึงกล้อง webcam ผ่าน MediaDevices API
2. จับภาพเฟรมจากวิดีโอทุก 2 วินาที
3. ส่งเฟรมไปยัง server ผ่าน FormData
4. แสดงผลการตรวจจับใน UI

### Backend (Python)
1. รับเฟรมภาพจาก client
2. ประมวลผลด้วย YOLO model
3. วิเคราะห์ผลลัพธ์และจำแนกประเภท
4. ส่งผลลัพธ์กลับไปยัง client

## 🔍 การตรวจจับ

ระบบจะตรวจจับการกระทำต่าง ๆ และจำแนกเป็น:
- **การทุจริต**: cheating, fraud, cheat, looking_around, phone
- **การกระทำปกติ**: อื่น ๆ

## 🛠️ การแก้ไขปัญหา

### ไม่สามารถเข้าถึงกล้องได้
- ตรวจสอบการอนุญาตกล้องในเบราว์เซอร์
- ตรวจสอบว่ากล้องไม่ได้ถูกใช้งานโดยแอปอื่น

### Server ไม่ตอบสนอง
- ตรวจสอบว่า server ทำงานที่ port 8000
- ตรวจสอบ CORS settings
- ดู console log สำหรับข้อผิดพลาด

### Model โหลดไม่ได้
- ตรวจสอบว่ามีไฟล์ `best_custom.pt` ในโฟลเดอร์ server
- รันคำสั่ง `python test_server.py` เพื่อทดสอบ

## 📸 การทำงานของปุ่มต่าง ๆ

- 🎬 **เริ่มกล้อง**: เปิดใช้งาน webcam
- ⏹️ **หยุดกล้อง**: ปิด webcam และหยุดการตรวจจับ
- 🔄 **สลับกล้อง**: เปลี่ยนระหว่างกล้องที่มีอยู่
- 👁️ **เริ่มตรวจจับ**: เริ่ม/หยุดการส่งเฟรมไปยัง AI
- 📥 **ดาวน์โหลด**: ดาวน์โหลดข้อมูล (ยังเป็น mock function)

---

🎉 **ระบบพร้อมใช้งานแล้ว!** สามารถตรวจจับการทุจริตแบบเรียลไทม์ได้