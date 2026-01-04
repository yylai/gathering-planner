import { useState, useEffect, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { UserResponse } from "@/hooks/useAvailabilityData";

interface ParticipantFormProps {
  email: string;
  existingResponse?: UserResponse | null;
  onSubmit: (data: {
    name: string;
    email: string;
    phone?: string;
    note?: string;
  }) => void;
}

export function ParticipantForm({ email, existingResponse, onSubmit }: ParticipantFormProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (existingResponse) {
      setName(existingResponse.name);
      setPhone(existingResponse.phone || "");
      setNote(existingResponse.note || "");
    }
  }, [existingResponse]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit({
      name: name.trim(),
      email,
      phone: phone.trim() || undefined,
      note: note.trim() || undefined,
    });
  };

  return (
    <div className="planner-box">
      <h2 className="planner-title">📝 Your Information</h2>
      <form onSubmit={handleSubmit} className="planner-form">
        <div className="form-group">
          <Label htmlFor="name" className="planner-label">
            Name: <span className="required">*</span>
          </Label>
          <Input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="planner-input"
            placeholder="Your full name"
          />
        </div>

        <div className="form-group">
          <Label htmlFor="email-display" className="planner-label">
            Email:
          </Label>
          <Input
            id="email-display"
            type="email"
            value={email}
            disabled
            className="planner-input"
          />
        </div>

        <div className="form-group">
          <Label htmlFor="phone" className="planner-label">
            Phone (Optional):
          </Label>
          <Input
            id="phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="planner-input"
            placeholder="(555) 123-4567"
          />
        </div>

        <div className="form-group">
          <Label htmlFor="note" className="planner-label">
            Guest Book Note (Optional - shared with everyone):
          </Label>
          <Textarea
            id="note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="planner-textarea"
            placeholder="Leave a message for everyone..."
            rows={4}
          />
        </div>

        <Button type="submit" className="planner-button">
          {existingResponse ? "Update Info →" : "Continue →"}
        </Button>
      </form>
    </div>
  );
}

