import { Router } from "express";
import { 
  markAttendance, 
  markBulkAttendance,
  getClassAttendance, 
  getStudentAttendance, 
  getClassStatistics 
} from "../controllers/attendanceControllers";
import { protect, studentProtect } from "../middleware/utils/authMiddelware"; // 👈 import middleware
import User from "../models/User";

const router = Router();

// POST /api/attendance/mark → Protected - Mark attendance for a single student
router.post("/mark", protect, markAttendance);

// POST /api/attendance/mark-bulk → Protected - Mark attendance for multiple students
router.post("/mark-bulk", protect, markBulkAttendance);

// GET /api/attendance/class/:classCode → Protected - Get all students' attendance for a classroom
router.get("/class/:classCode", protect, getClassAttendance);

// GET /api/attendance/student/:enrollmentNumber → Protected - Get full attendance history for a student
router.get("/student/:enrollmentNumber", protect, getStudentAttendance);

// GET /api/attendance/me → Protected (student) - Get authenticated student's full attendance history
router.get("/me", studentProtect, async (req, res) => {
  try {
    const studentId = (req as any).student.id;
    const student = await User.findById(studentId).select("enrollmentNumber");
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }
    (req as any).params = (req as any).params || {};
    (req as any).params.enrollmentNumber = (student as any).enrollmentNumber;
    return getStudentAttendance(req as any, res as any);
  } catch (error: any) {
    return res.status(500).json({ message: "Error resolving enrollment number", error: error.message });
  }
});

// GET /api/attendance/class/:classCode/me → Protected (student) - Get student's attendance for a specific classroom
router.get("/class/:classCode/me", studentProtect, async (req, res) => {
  try {
    const { classCode } = req.params;
    const studentId = (req as any).student.id;

    const attendance = await (await import('../models/Attendance')).default.findOne({ classCode, userId: studentId });

    if (!attendance) {
      return res.status(404).json({ message: 'No attendance record found for this classroom' });
    }

    return res.status(200).json({ message: 'Attendance record retrieved', attendance });
  } catch (error: any) {
    console.error('Error fetching student classroom attendance:', error);
    return res.status(500).json({ message: 'Error fetching attendance', error: error.message });
  }
});

// GET /api/attendance/class/:classCode/stats → Protected - Get attendance statistics for a classroom
router.get("/class/:classCode/stats", protect, getClassStatistics);

export default router;
