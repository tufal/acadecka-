// Displays the student's exam results by reading marks from the student API.
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api";
import Layout from "../../components/Layout";

// Loads the signed-in student's marks and renders their subject/exam results.
function StudentMarks() {
  const [marks, setMarks] = useState([]);
  useEffect(() => {
    api.get("/student/marks").then((r) => setMarks(r.data));
  }, []);
  return (
    <Layout title="Results">
      <section className="panel">
        <table>
          <thead>
            <tr>
              <th>Exam</th>
              <th>Subject</th>
              <th>Marks</th>
              <th>Maximum</th>
            </tr>
          </thead>
          <tbody>
            {marks.map((m) => (
              <tr key={m._id}>
                <td>{m.examName}</td>
                <td>{m.subjectCode}</td>
                <td>{m.marks}</td>
                <td>{m.maxMarks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </Layout>
  );
}

export default StudentMarks;
