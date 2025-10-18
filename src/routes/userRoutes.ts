import express from "express";
import { 
  loginStudent, 
  getStudentEnrollmentNumber, 
  resendOneTimeCode,
  getStudentProfile,
  updateStudentProfile,
  getStudentDashboard,
  getAllStudents,
  getMyProfile
} from "../controllers/userControllers";
import { studentProtect } from "../middleware/utils/authMiddelware";

const router = express.Router();

// Student login and enrollment routes
router.post("/login", loginStudent);
router.get("/enrollment/:enrollmentNumber", getStudentEnrollmentNumber);
router.post("/resend-code", resendOneTimeCode);

// Student profile routes
router.get("/me", studentProtect, (req, res) => {
  // delegate to controller; controller will read student from req.student
  return getMyProfile(req, res);
});
router.get("/profile/:enrollmentNumber", getStudentProfile);
router.put("/profile/:enrollmentNumber", updateStudentProfile);
router.get("/dashboard/:enrollmentNumber", getStudentDashboard);

// Admin/Teacher routes for student management
router.get("/all", getAllStudents);

export default router;
